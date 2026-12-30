---
id: parcel-detail
title: Parcel detail
kind: screen
flow: tracking
status: inferred
depends_on:
  - parcels-api
  - flag:live-map
states:
  - id: default
    image: images/628fec3c502f4a7ad9c5321894f12f1b0f41dd028de1665620c1baa4ebe7d943.webp
exits:
  - to: carrier-website
    on: Tap Carrier website
  - to: delete-parcel
    on: Tap Delete
  - to: sign-in
    on: Open the screen
    when: The session has expired
    kind: error
  - to: parcel-list
    on: Tap Back
    kind: back
---

The map at the top is shown only with the `live-map` flag on.
