
const Participant = require("../draw/model");
const Event = require("../event/model");
const Doorprize = require("../home/model");

module.exports = {
  index: async (req, res) => {
    try {
      // Mengambil statistik utama dari database.
      const [
        totalEvents,
        totalParticipants,
        totalWinners,
        totalPrizesValue,
        awardedPrizesValue,
        events,
        participants,
        doorprizes,
        recentWinnersData,
      ] = await Promise.all([
        Event.count(),
        Participant.count(),
        Participant.count({
          where: {
            doorprize_id: {
              [require("sequelize").Op.ne]: null,
            },
          },
        }),
        Doorprize.sum("qty"),
        Doorprize.sum("sisa"),
        Event.findAll({
          attributes: ["id", "nameEvent", "dateEvent", "createdAt"],
          order: [["createdAt", "DESC"]],
          raw: true,
        }),
        Participant.findAll({
          attributes: [
            "id",
            "name",
            "event_id",
            "doorprize_id",
            "skip",
            "createdAt",
            "updatedAt",
          ],
          raw: true,
        }),
        Doorprize.findAll({
          attributes: [
            "id",
            "event_id",
            "doorprize",
            "qty",
            "sisa",
            "createdAt",
          ],
          raw: true,
        }),
        Participant.findAll({
          attributes: [
            "id",
            "name",
            "event_id",
            "doorprize_id",
            "updatedAt",
          ],
          where: {
            doorprize_id: {
              [require("sequelize").Op.ne]: null,
            },
          },
          order: [["updatedAt", "DESC"]],
          limit: 6,
          raw: true,
        }),
      ]);

      const totalPrizes = Number(totalPrizesValue) || 0;
      const prizesAwarded = Number(awardedPrizesValue) || 0;
      const prizesRemaining = totalPrizes - prizesAwarded;

      // Peserta yang berstatus Skip.
      const skippedParticipantsData = participants.filter(
        (participant) => Number(participant.skip) === 1
      );

      const totalSkipped = skippedParticipantsData.length;

      // Peserta belum menang dan belum berstatus Skip.
      const participantsNotWon =
        totalParticipants - totalWinners - totalSkipped;

      const eventMap = new Map(
        events.map((item) => [String(item.id), item])
      );

      const doorprizeMap = new Map(
        doorprizes.map((item) => [String(item.id), item])
      );

    // Rekap doorprize berdasarkan masing-masing Event.
    const eventPrizeDistribution = events.map((event) => {
      const eventDoorprizes = doorprizes.filter(
        (item) => String(item.event_id) === String(event.id)
      );

      const eventTotalPrizes = eventDoorprizes.reduce(
        (total, item) => total + (Number(item.qty) || 0),
        0
      );

      const eventPrizesAwarded = eventDoorprizes.reduce(
        (total, item) => total + (Number(item.sisa) || 0),
        0
      );

      return {
        eventId: event.id,
        eventName: event.nameEvent,
        totalPrizes: eventTotalPrizes,
        prizesAwarded: eventPrizesAwarded,
        prizesRemaining: Math.max(
          0,
          eventTotalPrizes - eventPrizesAwarded
        ),
      };
    });


      // Data peserta Skip beserta Event asalnya.
const skippedParticipants = skippedParticipantsData
  .map((participant) => {
    const event = eventMap.get(String(participant.event_id));

    return {
      id: participant.id,
      name: participant.name,
      eventId: participant.event_id,
      eventName: event
        ? event.nameEvent
        : "Event tidak ditemukan",
      date: participant.updatedAt,
    };
  })
  .sort((a, b) => new Date(b.date) - new Date(a.date));

      // Data Hall of Winners.
      const recentWinners = recentWinnersData.map((winner) => {
        const event = eventMap.get(String(winner.event_id));
        const prize = doorprizeMap.get(String(winner.doorprize_id));

        return {
          id: winner.id,
          name: winner.name,
          eventName: event ? event.nameEvent : "Event tidak ditemukan",
          prizeName: prize ? prize.doorprize : "Doorprize tidak ditemukan",
          date: winner.updatedAt,
        };
      });

            // Perbandingan jumlah peserta dan pemenang per event.
            const eventComparison = events.map((event) => {
              const eventParticipants = participants.filter(
                (item) => String(item.event_id) === String(event.id)
              );

              const winnerCount = eventParticipants.filter(
                (item) => item.doorprize_id !== null
              ).length;

              const skippedCount = eventParticipants.filter(
        (item) => Number(item.skip) === 1
      ).length;

      const notWonCount = eventParticipants.filter(
        (item) =>
          item.doorprize_id === null &&
          Number(item.skip) !== 1
      ).length;

      return {
        name: event.nameEvent,
        participants: eventParticipants.length,
        winners: winnerCount,
        skipped: skippedCount,
        notWon: notWonCount,
      };
      });

      // Aktivitas dibuat dari timestamp data yang tersedia.
      // Ini bukan audit log aktivitas pengguna.
      const activities = [];

      events.forEach((event) => {
        activities.push({
          title: "Event dibuat",
          description: event.nameEvent,
          date: event.createdAt,
          type: "event",
        });
      });

      participants.forEach((participant) => {
        activities.push({
          title: participant.doorprize_id
            ? "Pemenang ditetapkan"
            : "Peserta terdaftar",
          description: participant.name,
          date: participant.doorprize_id
            ? participant.updatedAt
            : participant.createdAt,
          type: participant.doorprize_id ? "winner" : "participant",
        });
      });

      activities.sort(
        (a, b) => new Date(b.date) - new Date(a.date)
      );

      const recentActivities = activities.slice(0, 8);

      // Smart Insights berdasarkan data aktual.
      const insights = [];

      if (totalParticipants > 0) {
        const winRate = Math.round(
          (totalWinners / totalParticipants) * 100
        );

        insights.push({
          title: "Tingkat kemenangan peserta",
          description: `${winRate}% peserta telah mendapatkan doorprize.`,
          type: "info",
        });
      }

      if (participantsNotWon > 0) {
        insights.push({
          title: "Peserta belum menang",
          description: `${participantsNotWon} peserta belum mendapatkan doorprize.`,
          type: "warning",
        });
      }

      if (prizesRemaining <= 0 && totalPrizes > 0) {
        insights.push({
          title: "Seluruh doorprize telah dibagikan",
          description: "Tidak ada doorprize tersisa pada data aktif.",
          type: "success",
        });
      } else if (prizesRemaining > 0) {
        insights.push({
          title: "Doorprize masih tersedia",
          description: `${prizesRemaining} doorprize masih tersedia untuk dibagikan.`,
          type: "success",
        });
      }

      res.render("backend/blank", {
        title: "Door Prize",
        page_name: "Dashboard",
        page_open: "",
        session: req.session.user,

        dashboard: {
          totalEvents,
          totalParticipants,
          totalWinners,
          totalSkipped,
          skippedParticipants,
          participantsNotWon,
          totalPrizes,
          prizesAwarded,
          prizesRemaining,
          eventPrizeDistribution,
          winRate:
            totalParticipants > 0
              ? Math.round((totalWinners / totalParticipants) * 100)
              : 0,
          prizeProgress:
            totalPrizes > 0
              ? Math.round((prizesAwarded / totalPrizes) * 100)
              : 0,
          recentWinners,
          eventComparison,
          recentActivities,
          insights,
          eventOptions: events.map((event) => ({
            id: event.id,
            name: event.nameEvent,
          })),
        },
      });
      console.log(
        "DOORPRIZE DISTRIBUTION:",
        JSON.stringify(eventPrizeDistribution, null, 2)
      );
    } catch (error) {
      console.error("Dashboard error:", error);
      res.status(500).send("Gagal memuat data Dashboard.");
    }
  },

  // Fungsi upload lama tetap dipertahankan.
  upload: async (req, res) => {
    try {
      if (req.file == undefined) {
        return res.status(400).send("Please upload an excel file!");
      }

      let path = __basedir + "/public/assets/uploads/" + req.file.filename;
      const readXlsxFile = require("read-excel-file/node");

      readXlsxFile(path)
        .then((rows) => {
          rows.shift();

          let tutorials = [];

          rows.forEach((row) => {
            tutorials.push(Participant.create({ name: row[1] }));
          });

          Promise.all(tutorials)
            .then(() => {
              res.status(200).send({
                message:
                  "Uploaded the file successfully: " + req.file.originalname,
              });
            })
            .catch((error) => {
              res.status(500).send({
                message: "Fail to import data into database!",
                error: error.message,
              });
            });
        })
        .catch((error) => {
          res.status(500).send({
            message: "Could not read the Excel file.",
            error: error.message,
          });
        });
    } catch (err) {
      console.log(err);
      res.status(500).send({
        message: "Could not upload the file.",
      });
    }
  },
};
