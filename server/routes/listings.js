const express = require("express");
const Listing = require("../models/Listing");
const protect = require("../middleware/authMiddleware");
const Booking = require("../models/Booking");

const router = express.Router();

// Get all listings
router.get("/", async (req, res) => {
  try {
    const { city, guests, maxPrice } = req.query;
    const filter = {};

    if (city) {
      const safeCity = city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.city = new RegExp(safeCity, "i");
    }

    if (guests) {
      filter.maxGuests = { $gte: Number(guests) };
    }

    if (maxPrice) {
      filter.pricePerNight = { $lte: Number(maxPrice) };
    }

    const listings = await Listing.find(filter)
      .populate("host", "name")
      .sort({ createdAt: -1 });

    res.json({ listings });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not load listings." });
  }
});
router.get("/:id/availability", async (req, res) => {
  try {
    const { checkIn, checkOut } = req.query;

    if (!checkIn || !checkOut) {
      return res.status(400).json({
        message: "Please provide check-in and check-out dates.",
      });
    }

    const start = new Date(checkIn);
    const end = new Date(checkOut);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      return res.status(400).json({
        message: "Please provide a valid date range.",
      });
    }

    const conflict = await Booking.findOne({
      listing: req.params.id,
      status: "confirmed",
      checkIn: { $lt: end },
      checkOut: { $gt: start },
    });

    res.json({ available: !conflict });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not check availability." });
  }
});

// Get one listing by its ID
router.get("/:id", async (req, res) => {
  try {
    const listing = await Listing.findById(req.params.id)
      .populate("host", "name");

    if (!listing) {
      return res.status(404).json({ message: "Listing not found." });
    }

    res.json({ listing });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not load this listing." });
  }
});
router.post("/", protect, async (req, res) => {
  try {
    if (req.user.role !== "host") {
      return res.status(403).json({
        message: "Only hosts can create listings.",
      });
    }

    const {
      title,
      description,
      city,
      country,
      pricePerNight,
      maxGuests,
      amenities,
      images,
      location,
    } = req.body;

    if (
      !title ||
      !description ||
      !city ||
      !country ||
      !pricePerNight ||
      !maxGuests
    ) {
      return res.status(400).json({
        message: "Please provide all required listing details.",
      });
    }

    const listing = await Listing.create({
      host: req.user.id,
      title,
      description,
      city,
      country,
      pricePerNight,
      maxGuests,
      amenities: amenities || [],
      images: images || [],
      location: location || {},
    });

    res.status(201).json({ listing });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not create the listing." });
  }
});
router.patch("/:id", protect, async (req, res) => {
  try {
    if (req.user.role !== "host") {
      return res.status(403).json({
        message: "Only hosts can edit listings.",
      });
    }

    const allowedFields = [
      "title",
      "description",
      "city",
      "country",
      "pricePerNight",
      "maxGuests",
      "amenities",
      "images",
      "location",
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    const listing = await Listing.findOneAndUpdate(
      { _id: req.params.id, host: req.user.id },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!listing) {
      return res.status(404).json({
        message: "Listing not found, or you do not own it.",
      });
    }

    res.json({ listing });
  } catch (error) {
    console.error(error);
    res.status(400).json({ message: "Could not update the listing." });
  }
});
router.delete("/:id", protect, async (req, res) => {
  try {
    if (req.user.role !== "host") {
      return res.status(403).json({
        message: "Only hosts can delete listings.",
      });
    }

    const listing = await Listing.findOne({
      _id: req.params.id,
      host: req.user.id,
    });

    if (!listing) {
      return res.status(404).json({
        message: "Listing not found, or you do not own it.",
      });
    }

    const hasBookings = await Booking.exists({
      listing: listing._id,
    });

    if (hasBookings) {
      return res.status(409).json({
        message: "This listing has booking history and cannot be deleted.",
      });
    }

    await listing.deleteOne();

    res.json({ message: "Listing deleted successfully." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not delete the listing." });
  }
});

module.exports = router;