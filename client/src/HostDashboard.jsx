import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { formatCurrency, getCurrencyCode } from "./currency.js";

function getSavedUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

function formatHostRevenue(dashboard) {
  const totals = new Map();

  (dashboard.listings || []).forEach((listing) => {
    const currency = getCurrencyCode(listing.country);
    if (!totals.has(currency)) totals.set(currency, 0);
  });

  (dashboard.bookings || [])
    .filter((booking) => booking.status === "confirmed")
    .forEach((booking) => {
      const currency = getCurrencyCode(booking.listing?.country);
      const currentTotal = totals.get(currency) || 0;
      totals.set(currency, currentTotal + Number(booking.totalPrice || 0));
    });

  if (totals.size === 0) {
    totals.set("USD", Number(dashboard.summary.confirmedBookingRevenue || 0));
  }

  return [...totals.entries()]
    .map(([currency, total]) => formatCurrency(total, currency))
    .join(" · ");
}

function HostDashboard() {
  const user = getSavedUser();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const emptyForm = {
    title: "",
    description: "",
    city: "",
    country: "",
    pricePerNight: "",
    maxGuests: "2",
    amenities: "",
    image: "",
    latitude: "",
    longitude: "",
  };

  const [form, setForm] = useState(emptyForm);

  async function loadDashboard() {
    const token = localStorage.getItem("token");

    if (!token) {
      setError("Please sign in with a host account.");
      setLoading(false);
      return;
    }

    try {
      const response = await fetch("/api/host/dashboard", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not load the dashboard.");
      }

      setDashboard(data);
      setError("");
    } catch (err) {
      setError(err.message || "Could not connect to the server.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  async function handleCreateListing(event) {
    event.preventDefault();
    setSaving(true);
    setError("");

    const token = localStorage.getItem("token");

    const listing = {
      title: form.title,
      description: form.description,
      city: form.city,
      country: form.country,
      pricePerNight: Number(form.pricePerNight),
      maxGuests: Number(form.maxGuests),
      amenities: form.amenities
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
      images: form.image ? [form.image] : [],
      location: {
        latitude: Number(form.latitude) || 0,
        longitude: Number(form.longitude) || 0,
      },
    };

    try {
      const response = await fetch("/api/listings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(listing),
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not create the listing.");
      }

      setForm(emptyForm);
      await loadDashboard();
    } catch (err) {
      setError(err.message || "Could not connect to the server.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteListing(listingId) {
    const token = localStorage.getItem("token");

    try {
      const response = await fetch(`/api/listings/${listingId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not delete the listing.");
      }

      await loadDashboard();
    } catch (err) {
      setError(err.message || "Could not connect to the server.");
    }
  }

  if (!user || user.role !== "host") {
    return (
      <main className="content">
        <h1>Host space</h1>
        <p>Please sign in with a host account to manage stays.</p>
        <Link to="/account">Sign in / Join as a host</Link>
      </main>
    );
  }

  if (loading) {
    return (
      <main className="dashboard">
        <p className="message">Loading your hosting space…</p>
      </main>
    );
  }

  return (
    <main className="dashboard">
      <header className="dashboard-header">
        <p className="eyebrow">YOUR HOSTING SPACE</p>
        <h1>Hello, {user.name}</h1>
        <p>Manage your stays and see upcoming guest bookings.</p>
      </header>

      {error && <p className="message error">{error}</p>}

      {dashboard && (
        <>
          <section className="dashboard-summary">
            <article>
              <p>Your stays</p>
              <strong>{dashboard.summary.listingCount}</strong>
            </article>

            <article>
              <p>Upcoming bookings</p>
              <strong>{dashboard.summary.upcomingBookingCount}</strong>
            </article>

            <article>
              <p>Confirmed booking revenue</p>
              <strong>{formatHostRevenue(dashboard)}</strong>
            </article>
          </section>

          <section className="dashboard-section">
            <h2>Add a stay</h2>

            <form className="dashboard-form" onSubmit={handleCreateListing}>
              <label>
                Listing title
                <input
                  required
                  minLength="5"
                  value={form.title}
                  onChange={(event) =>
                    setForm({ ...form, title: event.target.value })
                  }
                />
              </label>

              <label>
                Description
                <textarea
                  required
                  minLength="20"
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                />
              </label>

              <label>
                City
                <input
                  required
                  value={form.city}
                  onChange={(event) =>
                    setForm({ ...form, city: event.target.value })
                  }
                />
              </label>

              <label>
                Country
                <input
                  required
                  value={form.country}
                  onChange={(event) =>
                    setForm({ ...form, country: event.target.value })
                  }
                />
              </label>

              <label>
                Price per night ({getCurrencyCode(form.country)})
                <input
                  required
                  type="number"
                  min="1"
                  value={form.pricePerNight}
                  onChange={(event) =>
                    setForm({ ...form, pricePerNight: event.target.value })
                  }
                />
              </label>

              <label>
                Maximum guests
                <input
                  required
                  type="number"
                  min="1"
                  value={form.maxGuests}
                  onChange={(event) =>
                    setForm({ ...form, maxGuests: event.target.value })
                  }
                />
              </label>

              <label>
                Amenities (separate with commas)
                <input
                  value={form.amenities}
                  onChange={(event) =>
                    setForm({ ...form, amenities: event.target.value })
                  }
                  placeholder="Wi-Fi, Garden, Kitchen"
                />
              </label>

              <label>
                Photo URL
                <input
                  type="url"
                  required
                  value={form.image}
                  onChange={(event) =>
                    setForm({ ...form, image: event.target.value })
                  }
                  placeholder="https://..."
                />
              </label>

              <label>
                Latitude
                <input
                  type="number"
                  step="any"
                  value={form.latitude}
                  onChange={(event) =>
                    setForm({ ...form, latitude: event.target.value })
                  }
                />
              </label>

              <label>
                Longitude
                <input
                  type="number"
                  step="any"
                  value={form.longitude}
                  onChange={(event) =>
                    setForm({ ...form, longitude: event.target.value })
                  }
                />
              </label>

              <button type="submit" disabled={saving}>
                {saving ? "Saving…" : "Create listing"}
              </button>
            </form>
          </section>

          <section className="dashboard-section">
            <h2>Your listings</h2>

            {dashboard.listings.length === 0 && (
              <p>You haven’t created a listing yet.</p>
            )}

            {dashboard.listings.length > 0 && (
              <div className="dashboard-list">
                {dashboard.listings.map((listing) => (
                  <article key={listing._id}>
                    <div>
                      <h3>{listing.title}</h3>
                      <p>
                        {listing.city}, {listing.country} ·{" "}
                        {formatCurrency(listing.pricePerNight, listing.country)}
                        {" / night"}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => deleteListing(listing._id)}
                    >
                      Delete
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="dashboard-section">
            <h2>Guest bookings</h2>

            {dashboard.bookings.length === 0 && (
              <p>No bookings for your stays yet.</p>
            )}

            {dashboard.bookings.length > 0 && (
              <div className="dashboard-list">
                {dashboard.bookings.map((booking) => (
                  <article key={booking._id}>
                    <div>
                      <h3>{booking.listing?.title || "Your stay"}</h3>
                      <p>Guest: {booking.guest?.name || "Guest"}</p>
                      <p>Status: {booking.status}</p>
                    </div>

                    <strong>
                      {formatCurrency(
                        booking.totalPrice,
                        booking.listing?.country
                      )}
                    </strong>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

export default HostDashboard;