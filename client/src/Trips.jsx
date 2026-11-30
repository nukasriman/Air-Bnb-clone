import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatCurrency } from "./currency.js";

function Trips() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadBookings() {
      const token = localStorage.getItem("token");

      if (!token) {
        setError("Please sign in to view your trips.");
        setLoading(false);
        return;
      }

      try {
        const response = await fetch("/api/bookings/mine", {
          headers: { Authorization: `Bearer ${token}` },
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Could not load your trips.");
        }

        setBookings(data.bookings);
      } catch (err) {
        setError(err.message || "Could not connect to the server.");
      } finally {
        setLoading(false);
      }
    }

    loadBookings();
  }, []);

  function formatDate(date) {
    return new Date(date).toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  }

  return (
    <main className="content trips-page">
      <p className="eyebrow">YOUR TRAVEL JOURNAL</p>
      <h1>Your trips</h1>

      {loading && <p className="message">Loading your trips…</p>}

      {!loading && error && (
        <div className="message error">
          <p>{error}</p>
          <Link to="/account">Sign in / Join</Link>
        </div>
      )}

      {!loading && !error && bookings.length === 0 && (
        <div className="message">
          <p>You don’t have any bookings yet.</p>
          <Link to="/">Explore stays</Link>
        </div>
      )}

      {!loading && !error && bookings.length > 0 && (
        <div className="trips-list">
          {bookings.map((booking) => (
            <article className="trip-card" key={booking._id}>
              {booking.listing?.images?.[0] && (
                <img
                  src={booking.listing.images[0]}
                  alt={booking.listing.title}
                  loading="lazy"
                />
              )}

              <div>
                <p className="eyebrow">{booking.status}</p>
                <h2>{booking.listing?.title || "Listing unavailable"}</h2>
                <p>
                  {booking.listing?.city}, {booking.listing?.country}
                </p>
                <p>
                  {formatDate(booking.checkIn)} → {formatDate(booking.checkOut)}
                </p>
                <p>
                  {booking.guests} guests · Total:{" "}
                  <strong>
                    {formatCurrency(
                      booking.totalPrice,
                      booking.listing?.country
                    )}
                  </strong>
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default Trips;