import { useEffect, useRef, useState } from "react";
import {
  Link,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import {
  CircleMarker,
  MapContainer,
  Popup,
  TileLayer,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

import Account from "./Account.jsx";
import ListingDetail from "./ListingDetail.jsx";
import Trips from "./Trips.jsx";
import HostDashboard from "./HostDashboard.jsx";
import { formatCurrency } from "./currency.js";

function readSavedUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

function readFavoriteIds() {
  try {
    const saved = JSON.parse(localStorage.getItem("favoriteListingIds") || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function App() {
  const location = useLocation();
  const savedUser = readSavedUser();

  function handleSignOut() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/";
  }

  return (
    <div className="app" data-route={location.pathname}>
      <header className="topbar">
        <Link className="brand" to="/" aria-label="Airbnb Clone home">
          ✦ Airbnb Clone
        </Link>

        <HeaderSearch />

        <nav className="header-actions">
          <Link
            className="host-link"
            to={savedUser?.role === "host" ? "/host" : "/account"}
          >
            {savedUser?.role === "host" ? "Host dashboard" : "Become a host"}
          </Link>

          <Link className="round-action" to="/account" aria-label="Account">
            ♙
          </Link>

          <Link className="round-action" to="/trips" aria-label="My trips">
            ☰
          </Link>

          {savedUser && (
            <>
              <span className="header-greeting">Hello, {savedUser.name}</span>
              <button type="button" onClick={handleSignOut}>
                Sign out
              </button>
            </>
          )}
        </nav>
      </header>

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/account" element={<Account />} />
        <Route path="/listing/:id" element={<ListingDetail />} />
        <Route path="/trips" element={<Trips />} />
        <Route path="/host" element={<HostDashboard />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  );
}

function HeaderSearch() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  function handleSubmit(event) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const params = new URLSearchParams();

    ["city", "guests", "maxPrice"].forEach((key) => {
      const value = String(formData.get(key) || "").trim();
      if (value) params.set(key, value);
    });

    const query = params.toString();
    navigate({ pathname: "/", search: query ? `?${query}` : "" });
  }

  return (
    <form
      key={searchParams.toString()}
      className="header-search"
      onSubmit={handleSubmit}
    >
      <label>
        <span>Where</span>
        <input
          name="city"
          defaultValue={searchParams.get("city") || ""}
          placeholder="Anywhere"
        />
      </label>

      <label>
        <span>Guests</span>
        <input
          name="guests"
          type="number"
          min="1"
          defaultValue={searchParams.get("guests") || ""}
          placeholder="Add guests"
        />
      </label>

      <label>
        <span>Max / night</span>
        <input
          name="maxPrice"
          type="number"
          min="1"
          defaultValue={searchParams.get("maxPrice") || ""}
          placeholder="Any price"
        />
      </label>

      <button className="search-submit" type="submit" aria-label="Search stays">
        ⌕
      </button>
    </form>
  );
}

function StayCard({ listing, isFavorite, onToggleFavorite }) {
  const rating = Number(listing.ratingAverage || 0);
  const reviewCount = Number(listing.reviewCount || 0);
  const isGuestFavorite = rating >= 4.8 && reviewCount >= 3;

  return (
    <article className="stay-card">
      <Link
        className="stay-photo-link"
        to={`/listing/${listing._id}`}
        aria-label={`View ${listing.title}`}
      >
        {listing.images?.[0] ? (
          <img
            className="stay-photo"
            src={listing.images[0]}
            alt={listing.title}
            loading="lazy"
          />
        ) : (
          <div className="stay-photo stay-photo-placeholder">✦</div>
        )}

        {isGuestFavorite && (
          <span className="favorite-badge">Guest favourite</span>
        )}
      </Link>

      <button
        className={`favorite-button ${isFavorite ? "is-favorite" : ""}`}
        type="button"
        aria-label={isFavorite ? "Remove from saved stays" : "Save this stay"}
        aria-pressed={isFavorite}
        onClick={() => onToggleFavorite(listing._id)}
      >
        {isFavorite ? "♥" : "♡"}
      </button>

      <Link className="stay-info" to={`/listing/${listing._id}`}>
        <div className="stay-location-rating">
          <strong>
            {listing.city}, {listing.country}
          </strong>
          {reviewCount > 0 ? (
            <span>★ {rating.toFixed(1)}</span>
          ) : (
            <span>New</span>
          )}
        </div>

        <p className="stay-title">{listing.title}</p>

        <p className="stay-guests">
          {listing.maxGuests} guests
          {listing.amenities?.length
            ? ` · ${listing.amenities.slice(0, 2).join(" · ")}`
            : ""}
        </p>

        <p className="stay-price">
          <strong>
            {formatCurrency(listing.pricePerNight, listing.country)}
          </strong>{" "}
          / night
        </p>
      </Link>
    </article>
  );
}

function CityCarousel({ city, listings, favorites, onToggleFavorite }) {
  const rowRef = useRef(null);

  function scrollRow(direction) {
    rowRef.current?.scrollBy({
      left: direction * rowRef.current.clientWidth * 0.8,
      behavior: "smooth",
    });
  }

  return (
    <section className="city-section">
      <div className="city-heading">
        <h2>Homes in {city}</h2>

        <div className="carousel-controls">
          <button
            type="button"
            aria-label={`Previous homes in ${city}`}
            onClick={() => scrollRow(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            aria-label={`More homes in ${city}`}
            onClick={() => scrollRow(1)}
          >
            ›
          </button>
        </div>
      </div>

      <div className="stay-row" ref={rowRef}>
        {listings.map((listing) => (
          <StayCard
            key={listing._id}
            listing={listing}
            isFavorite={favorites.includes(listing._id)}
            onToggleFavorite={onToggleFavorite}
          />
        ))}
      </div>
    </section>
  );
}

function ListingMap({ listings }) {
  const mappableListings = listings.filter((listing) => {
    const latitude = listing.location?.latitude;
    const longitude = listing.location?.longitude;

    return (
      latitude !== undefined &&
      latitude !== null &&
      latitude !== "" &&
      longitude !== undefined &&
      longitude !== null &&
      longitude !== "" &&
      Number.isFinite(Number(latitude)) &&
      Number.isFinite(Number(longitude)) &&
      Number(latitude) >= -90 &&
      Number(latitude) <= 90 &&
      Number(longitude) >= -180 &&
      Number(longitude) <= 180
    );
  });

  if (mappableListings.length === 0) {
    return (
      <p className="message">
        No map locations are available for these stays yet.
      </p>
    );
  }

  const firstListing = mappableListings[0];

  return (
    <MapContainer
      key={mappableListings.map((listing) => listing._id).join("-")}
      className="discovery-map"
      center={[
        Number(firstListing.location.latitude),
        Number(firstListing.location.longitude),
      ]}
      zoom={11}
      scrollWheelZoom={false}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />

      {mappableListings.map((listing) => (
        <CircleMarker
          key={listing._id}
          center={[
            Number(listing.location.latitude),
            Number(listing.location.longitude),
          ]}
          radius={9}
          pathOptions={{
            color: "#315d4e",
            fillColor: "#315d4e",
            fillOpacity: 0.85,
          }}
        >
          <Popup>
            <strong>{listing.title}</strong>
            <br />
            {listing.city}, {listing.country}
            <br />
            {formatCurrency(listing.pricePerNight, listing.country)} / night
            <br />
            <Link to={`/listing/${listing._id}`}>View this stay</Link>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}

function Home() {
  const [searchParams] = useSearchParams();
  const query = searchParams.toString();

  const [listings, setListings] = useState([]);
  const [favorites, setFavorites] = useState(readFavoriteIds);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const filters = new URLSearchParams(query);
    const apiParams = new URLSearchParams();

    ["city", "guests", "maxPrice"].forEach((key) => {
      const value = filters.get(key);
      if (value) apiParams.set(key, value);
    });

    const apiQuery = apiParams.toString();
    const url = apiQuery ? `/api/listings?${apiQuery}` : "/api/listings";
    const controller = new AbortController();

    async function loadListings() {
      setLoading(true);
      setError("");

      try {
        const response = await fetch(url, { signal: controller.signal });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || "Could not load listings.");
        }

        setListings(data.listings || []);
      } catch (err) {
        if (err.name !== "AbortError") {
          setError(err.message || "Could not connect to the server.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadListings();
    return () => controller.abort();
  }, [query]);

  function toggleFavorite(listingId) {
    const nextFavorites = favorites.includes(listingId)
      ? favorites.filter((id) => id !== listingId)
      : [...favorites, listingId];

    setFavorites(nextFavorites);
    localStorage.setItem("favoriteListingIds", JSON.stringify(nextFavorites));
  }

  const cityGroups = listings.reduce((groups, listing) => {
    const city = listing.city?.trim() || "Other places";
    const key = city.toLowerCase();

    if (!groups[key]) {
      groups[key] = { city, listings: [] };
    }

    groups[key].listings.push(listing);
    return groups;
  }, {});

  return (
    <main className="content home-page">
      {loading && <p className="message">Finding stays…</p>}

      {!loading && error && (
        <div className="message error">
          <p>{error}</p>
          <button type="button" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      )}

      {!loading && !error && listings.length === 0 && (
        <p className="message">No stays found. Try another search.</p>
      )}

      {!loading && !error && listings.length > 0 && (
        <>
          {Object.values(cityGroups).map((group) => (
            <CityCarousel
              key={group.city}
              city={group.city}
              listings={group.listings}
              favorites={favorites}
              onToggleFavorite={toggleFavorite}
            />
          ))}

          <section className="home-map-section">
            <h2>Explore stays on the map</h2>
            <ListingMap listings={listings} />
          </section>
        </>
      )}
    </main>
  );
}

function NotFound() {
  return (
    <main className="content">
      <h1>Page not found</h1>
      <Link to="/">Back to stays</Link>
    </main>
  );
}

export default App;