const Participant = require("./model");
var Event = require("../event/model");
const DoorprizeModel = require("../home/model");

module.exports = {
  index: async (req, res) => {
    const { doorprize, qty, event } = req.body;
    try {
      res.render("draw", {
        title: "Door Prize",
        qty: qty,
        event: event,
        doorprize: doorprize,
      });
    } catch (error) {
      console.log(error);
    }
  },

  
names: async (req, res) => {
  const { event, doorprize, qty } = req.body;
  const requestedQty = Math.max(1, Number(qty) || 1);

  try {
    const selectedDoorprize = await DoorprizeModel.findByPk(doorprize);

    if (!selectedDoorprize) {
      return res.status(404).json({
        msg: "DOORPRIZE_NOT_FOUND",
        message: "Data hadiah tidak ditemukan.",
        data: [],
      });
    }

    // Baca konfigurasi Priority hadiah.
    let priorityIds = [];

    try {
      priorityIds = JSON.parse(selectedDoorprize.priority || "[]")
        .map(Number);
    } catch (error) {
      return res.status(400).json({
        msg: "INVALID_PRIORITY",
        message: "Konfigurasi kategori hadiah tidak valid.",
        data: [],
      });
    }

    const isAllPriority = priorityIds.includes(1);

    // Ambil seluruh peserta aktif dari Event yang dipilih.
    const participants = await Participant.findAll({
      attributes: [
        "id",
        "name",
        "priorityId",
        "doorprize_id",
        "skip",
      ],
      include: [
        {
          model: Event,
          attributes: ["id", "nameEvent"],
          where: {
            nameEvent: event,
          },
          required: true,
        },
      ],
    });

    // Periksa kecocokan Priority.
    const priorityMatched = participants.filter((participant) => {
      return isAllPriority ||
        priorityIds.includes(Number(participant.priorityId));
    });

    // Peserta yang sudah menang.
    const alreadyWon = participants.filter(
      (participant) => participant.doorprize_id !== null
    );

    // Peserta yang berstatus Skip.
    const skipped = participants.filter(
      (participant) => Number(participant.skip) === 1
    );

    // Peserta yang memenuhi semua syarat Draw.
    const eligible = participants.filter((participant) => {
      const priorityOK =
        isAllPriority ||
        priorityIds.includes(Number(participant.priorityId));

      return (
        priorityOK &&
        participant.doorprize_id === null &&
        participant.skip === null
      );
    });

    let reason = null;

    if (eligible.length < requestedQty) {
      if (eligible.length === 0) {
        if (priorityMatched.length === 0) {
          reason = "PRIORITY_MISMATCH";
        } else if (
          skipped.length === participants.length &&
          participants.length > 0
        ) {
          reason = "ALL_SKIPPED";
        } else if (
          alreadyWon.length === participants.length &&
          participants.length > 0
        ) {
          reason = "ALL_WON";
        } else {
          reason = "NO_ELIGIBLE_PARTICIPANTS";
        }
      } else {
        reason = "INSUFFICIENT_PARTICIPANTS";
      }
    }

    return res.json({
      msg: "200",
      reason: reason,
      data: eligible,
      stats: {
        total: participants.length,
        priorityMatched: priorityMatched.length,
        alreadyWon: alreadyWon.length,
        skipped: skipped.length,
        available: eligible.length,
        requested: requestedQty,
      },
    });
  } catch (err) {
    console.error("Draw names error:", err);

    return res.status(500).json({
      msg: "ERROR",
      message: "Terjadi kesalahan saat memeriksa peserta Draw.",
      data: [],
    });
  }
},


  save: async (req, res) => {
    const { event, doorprize, draw, skip } = req.body;

    try {
      if (draw) {
        for (let h = 0; h < draw.length; h++) {
          await Participant.update(
            { doorprize_id: doorprize },
            {
              where: {
                id: draw[h],
              },
            }
          );
        }

        const data = await DoorprizeModel.findByPk(doorprize);

        await DoorprizeModel.update(
          { sisa: data.sisa + draw.length },
          {
            where: {
              id: doorprize,
            },
          }
        );
      }

      if (skip) {
        for (let i = 0; i < skip.length; i++) {
          await Participant.update(
            { skip: 1 },
            {
              where: {
                id: skip[i],
              },
            }
          );
        }
      }

      res.json({
        msg: "200",
        event: event,
      });
    } catch (err) {
      console.log(err);
    }
  },
};
