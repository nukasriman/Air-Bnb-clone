const express = require("express");
const mongoose = require("mongoose");
const Booking = require("../models/Booking");
const Listing = require("../models/Listing");
const Review = require("../models/Review");
const protect = require("../middleware/authMiddleware");

const router = express.Router();

// Get reviews for a listing. This route is public.
router.get("/:listingId", async (req, res) => {
  try {
    const { listingId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(listingId)) {
      return res.status(400).json({ message: "Invalid listing ID." });
    }

    const reviews = await Review.find({ listing: listingId })
      .populate("guest", "name")
      .sort({ createdAt: -1 });

    res.json({ reviews });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not load reviews." });
  }
});

// Find this guest's completed booking for the listing that still needs a review.
router.get("/:listingId/eligible-booking", protect, async (req, res) => {
  try {
    if (req.user.role !== "guest") {
      return res.status(403).json({ message: "Only guests can review a stay." });
    }

    const { listingId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(listingId)) {
      return res.status(400).json({ message: "Invalid listing ID." });
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const existingReviews = await Review.find({
      listing: listingId,
      guest: req.user.id,
    }).select("booking");

    const reviewedBookingIds = existingReviews.map((review) => review.booking);

    const booking = await Booking.findOne({
      listing: listingId,
      guest: req.user.id,
      status: "confirmed",
      checkOut: { $lt: today },
      _id: { $nin: reviewedBookingIds },
    }).sort({ checkOut: -1 });

    res.json({ booking: booking || null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Could not check review eligibility." });
  }
});

// Submit a review for a completed booking.
router.post("/:listingId", protect, async (req, res) => {
  try {
    if (req.user.role !== "guest") {
      return res.status(403).json({ message: "Only guests can review a stay." });
    }

    const { listingId } = req.params;
    const { bookingId, rating, comment } = req.body;

    if (
      !mongoose.Types.ObjectId.isValid(listingId) ||
      !mongoose.Types.ObjectId.isValid(bookingId)
    ) {
      return res.status(400).json({ message: "Invalid listing or booking ID." });
    }

    const numericRating = Number(rating);
    const trimmedComment =
      typeof comment === "string" ? comment.trim() : "";

    if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ message: "Rating must be from 1 to 5." });
    }

    if (trimmedComment.length < 5 || trimmedComment.length > 1000) {
      return res.status(400).json({
        message: "Review comments must be between 5 and 1000 characters.",
      });
    }

    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);

    const booking = await Booking.findOne({
      _id: bookingId,
      listing: listingId,
      guest: req.user.id,
      status: "confirmed",
      checkOut: { $lt: today },
    });

    if (!booking) {
      return res.status(403).json({
        message: "A completed booking is required to review this stay.",
      });
    }

    const review = await Review.create({
      listing: listingId,
      booking: booking._id,
      guest: req.user.id,
      rating: numericRating,
      comment: trimmedComment,
    });

    const [ratingStats] = await Review.aggregate([
      { $match: { listing: new mongoose.Types.ObjectId(listingId) } },
      {
        $group: {
          _id: null,
          average: { $avg: "$rating" },
          count: { $sum: 1 },
        },
      },
    ]);

    await Listing.findByIdAndUpdate(listingId, {
      ratingAverage: Number(ratingStats.average.toFixed(1)),
      reviewCount: ratingStats.count,
    });

    const populatedReview = await Review.findById(review._id).populate(
      "guest",
      "name"
    );

    res.status(201).json({ review: populatedReview });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "You have already reviewed this booking.",
      });
    }

    console.error(error);
    res.status(500).json({ message: "Could not submit the review." });
  }
});

module.exports = router;