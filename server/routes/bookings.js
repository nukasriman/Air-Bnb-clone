const express = require("express");
const Booking = require("../models/Booking");
const Listing = require("../models/Listing");
const protect = require("../middleware/authMiddleware");

const router = express.Router();

// Keep booking requests for the same listing in order
const listingQueues = new Map();

async function runInListingQueue(listingId, task) {
  const previous = listingQueues.get(listingId) || Promise.resolve();

  let release;
  const current = new Promise((resolve) => {
    release = resolve;
  });

  listingQueues.set(listingId, current);

  await previous;

  try {
    return await task();
  } finally {
    release();

    if (listingQueues.get(listingId) === current) {
      listingQueues.delete(listingId);
    }
  }
}

// Get the signed-in guest's bookings
router.get("/mine", protect, async (req, res) => {
  try {
    const bookings = await Booking.find({ guest: req.user.id })
      .populate("listing")
      .sort({ checkIn: 1 });

    res.json({ bookings });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not load bookings." });
  }
});

// Create a booking
router.post("/", protect, async (req, res) => {
  try {
    if (req.user.role !== "guest") {
      return res.status(403).json({
        message: "Only guest accounts can book a stay.",
      });
    }

    const { listingId, checkIn, checkOut, guests } = req.body;

    if (!listingId || !checkIn || !checkOut || !guests) {
      return res.status(400).json({
        message: "Listing, dates, and guest count are required.",
      });
    }

    const start = new Date(`${checkIn}T00:00:00.000Z`);
    const end = new Date(`${checkOut}T00:00:00.000Z`);
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      start < today ||
      end <= start
    ) {
      return res.status(400).json({
        message: "Choose valid future check-in and check-out dates.",
      });
    }

    if (!Number.isInteger(Number(guests)) || Number(guests) < 1) {
      return res.status(400).json({
        message: "Guest count must be a positive whole number.",
      });
    }

    const booking = await runInListingQueue(listingId, async () => {
      const listing = await Listing.findById(listingId);

      if (!listing) {
        throw new Error("Listing not found.");
      }

      if (Number(guests) > listing.maxGuests) {
        throw new Error(`This stay allows up to ${listing.maxGuests} guests.`);
      }

      const conflict = await Booking.findOne({
        listing: listingId,
        status: "confirmed",
        checkIn: { $lt: end },
        checkOut: { $gt: start },
      });

      if (conflict) {
        throw new Error("Those dates are already booked.");
      }

      const nights = (end - start) / 86400000;

      return Booking.create({
        listing: listingId,
        guest: req.user.id,
        checkIn: start,
        checkOut: end,
        guests: Number(guests),
        totalPrice: nights * listing.pricePerNight,
      });
    });

    res.status(201).json({ booking });
  } catch (error) {
    console.error(error);
    const status = error.message === "Listing not found." ? 404 : 400;
    res.status(status).json({ message: error.message || "Could not create booking." });
  }
});

module.exports = router;