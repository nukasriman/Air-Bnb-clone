const express = require("express");
const Listing = require("../models/Listing");
const Booking = require("../models/Booking");
const protect = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/dashboard", protect, async (req, res) => {
  try {
    if (req.user.role !== "host") {
      return res.status(403).json({
        message: "Only host accounts can view this dashboard.",
      });
    }

    const listings = await Listing.find({ host: req.user.id }).sort({
      createdAt: -1,
    });

    const listingIds = listings.map((listing) => listing._id);

    const bookings = await Booking.find({
      listing: { $in: listingIds },
    })
      .populate("listing", "title city images")
      .populate("guest", "name email")
      .sort({ checkIn: 1 });

    const upcomingBookings = bookings.filter(
      (booking) =>
        booking.status === "confirmed" &&
        booking.checkOut > new Date()
    );

    const revenue = bookings
      .filter((booking) => booking.status === "confirmed")
      .reduce((total, booking) => total + booking.totalPrice, 0);

    res.json({
      listings,
      bookings,
      summary: {
        listingCount: listings.length,
        upcomingBookingCount: upcomingBookings.length,
        confirmedBookingRevenue: revenue,
      },
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({
      message: "Could not load the host dashboard.",
    });
  }
});

module.exports = router;