# Kona — Product Spec

> Leave every corner cleaner. #LeaveCleaner · #HarKonaSaaf

Kona is an app that turns pollution cleanups into a movement: people spot dirty areas, volunteers join, cleanups are proven with photos, and contributed hours earn SocialCoins redeemable at partner businesses.

Origin: founder volunteers in beach and river cleanups in Mumbai (Juhu Koliwada near Versova, along the Mithi River). Goal is a clean-environment movement across India, then globally.

## Core loop

**Spot → Mobilize → Clean → Reward**

### 1. Spot
- A **Spotter** registers an area that needs cleaning in any city.
- Area can be a **perimeter** (polygon on a map) or a **track / walking path** (a recorded line).
- Spotter adds photos and a short description of the current state.
- Spotters also earn coins for verified spots (proposed).

### 2. Mobilize
- **Volunteer onboarding**: sign up, profile, city, availability.
- Volunteers discover nearby spots and cleanup events and join them.
- Organizer creates a cleanup event on a spot (date, time, meeting point, max volunteers).

### 3. Clean & prove
- At the location, volunteers **check in** (GPS must be inside the registered perimeter/path).
- **Before photo** pinned at the location at start, **after photo** at the end.
- **Check out** at the end; hours = check-out minus check-in.

### 4. Reward
- Contributed hours convert into **SocialCoins**.
- Coins are redeemed for discounts at partner businesses (coffee shops and e-commerce coffee brands first).

## Where the AI fits
- **Before/after verification**: compare photos to confirm a cleanup actually happened and estimate waste removed.
- **Waste classification**: identify waste types in photos (plastic, glass, cloth, e-waste, etc.).
- **Hotspot mapping**: combine spots, photos and repeat reports to show areas that get dirty again and again.

## SocialCoins rules (proposed, adjust as needed)
- Example conversion: 1 verified hour = 10 coins; 50 coins = 10% off at a partner.
- Coins are **reward points only**: no cash value, not transferable, not sellable.
- Hours only count with valid GPS check-in/out inside the area plus passing photo verification.
- Monthly redemption cap per user, so partners aren't overexposed.

## Partners
- Start with 3–5 independent cafés near cleanup locations, plus eco-minded coffee brands.
- Partner offers a discount; Kona brings them customers and positive brand content.
- Later: bookstores, gyms, bike rentals; possibly featured listings for partners.

## User roles
- Spotter
- Volunteer
- Organizer (runs a cleanup event)
- Partner (business redeeming coins)
- Admin

## MVP (version 1)
1. Spot an area (perimeter or path) with photos.
2. Volunteer sign-up and joining a cleanup.
3. GPS check-in/out + before/after photos.
4. Hours tracked per volunteer.

Add after a few real cleanups: SocialCoins, partner redemption, AI verification, hotspot maps.

## Open questions
- Platform: mobile app, web app, or both first?
- Final coin conversion rates and caps.
- How partners validate a redemption (QR code? coupon code?).
- Group cleanups: does every volunteer need their own before/after photo, or one per event?
