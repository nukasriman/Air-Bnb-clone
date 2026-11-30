import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { formatCurrency } from "./currency.js";

function getSavedUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

function ListingDetail() {
  const [listing, setListing] = useState(null);
  const [error, setError] = useState("");

  const [dates, setDates] = useState({
    checkIn: "",
    checkOut: "",
    guests: "1",
  });
  const [available, setAvailable] = useState(null);
  const [checking, setChecking] = useState(false);
  const [bookingMessage, setBookingMessage] = useState("");
  const [bookingError, setBookingError] = useState("");
  const [bookingLoading, setBookingLoading] = useState(false);

  const [reviews, setReviews] = useState([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState("");
  const [eligibleBooking, setEligibleBooking] = useState(null);
  const [reviewRating, setReviewRating] = useState("5");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewMessage, setReviewMessage] = useState("");
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  const listingId = window.location.pathname
    .split("/")
    .filter(Boolean)
    .pop();

  function updateDate(field, value) {
    setDates((currentDates) => ({
      ...currentDates,
      [field]: value,
    }));
    setBookingMessage("");
    setBookingError("");
  }

  async function loadReviews() {
    setReviewsLoading(true);
    setReviewsError("");

    try {
      const response = await fetch(`/api/reviews/${listingId}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not load reviews.");
      }

      setReviews(data.reviews || []);
    } catch (err) {
      setReviewsError(err.message || "Could not connect to the server.");
    } finally {
      setReviewsLoading(false);
    }
  }

  async function loadEligibleBooking() {
    const user = getSavedUser();
    const token = localStorage.getItem("token");

    if (!token || user?.role !== "guest") {
      setEligibleBooking(null);
      return;
    }

    try {
      const response = await fetch(
        `/api/reviews/${listingId}/eligible-booking`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await response.json();

      if (response.ok) {
        setEligibleBooking(data.booking || null);
      }
    } catch {
      setEligibleBooking(null);
    }
  }

  useEffect(() => {
    async function loadListing() {
      try {
        const response = await fetch(`/api/listings/${listingId}`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Could not load this stay.");
        }

        setListing(data.listing);
      } catch (err) {
        setError(err.message || "Could not connect to the server.");
      }
    }

    loadListing();
    loadReviews();
    loadEligibleBooking();
  }, [listingId]);

  useEffect(() => {
    if (
      !dates.checkIn ||
      !dates.checkOut ||
      dates.checkOut <= dates.checkIn
    ) {
      setAvailable(null);
      return;
    }

    const controller = new AbortController();

    async function checkAvailability() {
      setChecking(true);

      try {
        const params = new URLSearchParams({
          checkIn: dates.checkIn,
          checkOut: dates.checkOut,
        });

        const response = await fetch(
          `/api/listings/${listingId}/availability?${params}`,
          { signal: controller.signal }
        );
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Could not check those dates.");
        }

        setAvailable(data.available);
      } catch (err) {
        if (err.name !== "AbortError") {
          setBookingError(err.message || "Could not check availability.");
        }
      } finally {
        setChecking(false);
      }
    }

    checkAvailability();

    return () => controller.abort();
  }, [listingId, dates.checkIn, dates.checkOut]);

  async function handleBooking(event) {
    event.preventDefault();
    setBookingError("");
    setBookingMessage("");

    const token = localStorage.getItem("token");
    const user = getSavedUser();

    if (!token) {
      setBookingError("Please sign in as a guest before booking.");
      return;
    }

    if (user?.role !== "guest") {
      setBookingError("Only guest accounts can book a stay.");
      return;
    }

    if (available !== true) {
      setBookingError("Choose available dates before booking.");
      return;
    }

    setBookingLoading(true);

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          listingId,
          checkIn: dates.checkIn,
          checkOut: dates.checkOut,
          guests: Number(dates.guests),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not create your booking.");
      }

      setBookingMessage(
        `Booking confirmed. Total: ${formatCurrency(
          data.booking.totalPrice,
          listing.country
        )}.`
      );
      setAvailable(false);
    } catch (err) {
      setBookingError(err.message || "Could not connect to the server.");
    } finally {
      setBookingLoading(false);
    }
  }

  async function handleReviewSubmit(event) {
    event.preventDefault();
    setReviewMessage("");
    setReviewsError("");

    const token = localStorage.getItem("token");

    if (!token || !eligibleBooking) {
      setReviewsError("A completed stay is required to submit a review.");
      return;
    }

    setReviewSubmitting(true);

    try {
      const response = await fetch(`/api/reviews/${listingId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bookingId: eligibleBooking._id,
          rating: Number(reviewRating),
          comment: reviewComment,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not submit your review.");
      }

      setReviewComment("");
      setReviewRating("5");
      setEligibleBooking(null);
      setReviewMessage("Thanks! Your review has been submitted.");

      await loadReviews();

      const listingResponse = await fetch(`/api/listings/${listingId}`);
      const listingData = await listingResponse.json();

      if (listingResponse.ok) {
        setListing(listingData.listing);
      }
    } catch (err) {
      setReviewsError(err.message || "Could not connect to the server.");
    } finally {
      setReviewSubmitting(false);
    }
  }

  if (error) {
    return (
      <main className="content">
        <p className="message error">{error}</p>
        <Link to="/">Back to stays</Link>
      </main>
    );
  }

  if (!listing) {
    return (
      <main className="content">
        <p className="message">Loading stay…</p>
      </main>
    );
  }

  const nights =
    dates.checkIn && dates.checkOut && dates.checkOut > dates.checkIn
      ? (new Date(`${dates.checkOut}T00:00:00Z`) -
          new Date(`${dates.checkIn}T00:00:00Z`)) /
        86400000
      : 0;

  const today = new Date().toISOString().slice(0, 10);
  const user = getSavedUser();
  const latitude = Number(listing.location?.latitude);
  const longitude = Number(listing.location?.longitude);
  const hasMapLocation =
    Number.isFinite(latitude) && Number.isFinite(longitude);

  return (
    <main className="content detail-page">
      <Link to="/">← Back to stays</Link>

      <p className="eyebrow">
        {listing.city}, {listing.country}
      </p>
      <h1>{listing.title}</h1>

      {listing.images?.[0] && (
        <img
          className="detail-image"
          src={listing.images[0]}
          alt={listing.title}
        />
      )}

      <p>
        {listing.maxGuests} guests · Hosted by {listing.host?.name}
      </p>
      <p>{listing.description}</p>

      <h2>
        {formatCurrency(listing.pricePerNight, listing.country)}{" "}
        <small>/ night</small>
      </h2>

      <h3>Amenities</h3>
      <ul>
        {listing.amenities?.map((amenity) => (
          <li key={amenity}>{amenity}</li>
        ))}
      </ul>

      <section className="map-section">
        <h2>Where you’ll stay</h2>

        {hasMapLocation ? (
          <MapContainer
            className="listing-map"
            center={[latitude, longitude]}
            zoom={13}
            scrollWheelZoom={false}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            <CircleMarker
              center={[latitude, longitude]}
              radius={10}
              pathOptions={{
                color: "#315d4e",
                fillColor: "#315d4e",
                fillOpacity: 0.8,
              }}
            >
              <Popup>
                {listing.title}
                <br />
                {listing.city}, {listing.country}
              </Popup>
            </CircleMarker>
          </MapContainer>
        ) : (
          <p className="message">
            Map location isn’t available for this stay.
          </p>
        )}
      </section>

      <section className="booking-panel">
        <h2>Choose your dates</h2>

        <form className="booking-form" onSubmit={handleBooking}>
          <label>
            Check-in
            <input
              type="date"
              min={today}
              required
              value={dates.checkIn}
              onChange={(event) => updateDate("checkIn", event.target.value)}
            />
          </label>

          <label>
            Check-out
            <input
              type="date"
              min={dates.checkIn || today}
              required
              value={dates.checkOut}
              onChange={(event) => updateDate("checkOut", event.target.value)}
            />
          </label>

          <label>
            Guests
            <select
              value={dates.guests}
              onChange={(event) =>
                setDates({ ...dates, guests: event.target.value })
              }
            >
              {Array.from({ length: listing.maxGuests }, (_, index) => (
                <option key={index + 1} value={index + 1}>
                  {index + 1} guest{index === 0 ? "" : "s"}
                </option>
              ))}
            </select>
          </label>

          {checking && <p>Checking those dates…</p>}

          {available === true && (
            <p className="availability-message">
              Those dates are available.
            </p>
          )}

          {available === false && !bookingMessage && (
            <p className="availability-message error">
              Those dates are already booked.
            </p>
          )}

          {nights > 0 && (
            <p>
              {nights} nights · Total:{" "}
              <strong>
                {formatCurrency(
                  nights * listing.pricePerNight,
                  listing.country
                )}
              </strong>
            </p>
          )}

          {bookingError && <p className="form-error">{bookingError}</p>}
          {bookingMessage && (
            <p className="availability-message">{bookingMessage}</p>
          )}

          <button
            type="submit"
            disabled={bookingLoading || available !== true}
          >
            {bookingLoading ? "Booking…" : "Request to book"}
          </button>

          <p className="muted">
            Sign in as a guest before booking.{" "}
            <Link to="/account">Sign in / Join</Link>
          </p>
        </form>
      </section>

      <section className="review-section">
        <h2>
          Reviews{" "}
          {listing.reviewCount > 0
            ? `· ★ ${listing.ratingAverage} (${listing.reviewCount})`
            : ""}
        </h2>

        {reviewsLoading && <p className="message">Loading reviews…</p>}

        {!reviewsLoading && reviewsError && (
          <p className="message error">{reviewsError}</p>
        )}

        {!reviewsLoading && !reviewsError && reviews.length === 0 && (
          <p className="message">No reviews yet for this stay.</p>
        )}

        {!reviewsLoading && reviews.length > 0 && (
          <div className="review-list">
            {reviews.map((review) => (
              <article className="review-card" key={review._id}>
                <div className="review-heading">
                  <strong>{review.guest?.name || "Guest"}</strong>
                  <span>{"★".repeat(review.rating)}</span>
                </div>
                <p>{review.comment}</p>
                <small>
                  {new Date(review.createdAt).toLocaleDateString()}
                </small>
              </article>
            ))}
          </div>
        )}

        {reviewMessage && (
          <p className="availability-message">{reviewMessage}</p>
        )}

        {user?.role === "guest" && eligibleBooking && (
          <form className="review-form" onSubmit={handleReviewSubmit}>
            <h3>How was your stay?</h3>

            <label>
              Rating
              <select
                value={reviewRating}
                onChange={(event) => setReviewRating(event.target.value)}
              >
                <option value="5">5 — Excellent</option>
                <option value="4">4 — Very good</option>
                <option value="3">3 — Good</option>
                <option value="2">2 — Fair</option>
                <option value="1">1 — Poor</option>
              </select>
            </label>

            <label>
              Your review
              <textarea
                required
                minLength="5"
                maxLength="1000"
                value={reviewComment}
                onChange={(event) => setReviewComment(event.target.value)}
                placeholder="Share what you liked about your stay."
              />
            </label>

            <button type="submit" disabled={reviewSubmitting}>
              {reviewSubmitting ? "Submitting…" : "Submit review"}
            </button>
          </form>
        )}

        {user?.role === "guest" && !eligibleBooking && (
          <p className="muted">
            You can leave a review after a confirmed stay is completed.
          </p>
        )}

        {!user && (
          <p className="muted">
            Sign in as a guest to leave a review after your stay.{" "}
            <Link to="/account">Sign in / Join</Link>
          </p>
        )}
      </section>
    </main>
  );
}

export default ListingDetail;