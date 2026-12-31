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
    title: In transit
    image: images/628fec3c502f4a7ad9c5321894f12f1b0f41dd028de1665620c1baa4ebe7d943.webp
  - id: out-for-delivery
    title: Out for delivery
    image: images/810e118eccc500661d59daa29c3e133a687d72c21a3933779b4155f5aeab4564.webp
    when: The courier has the parcel
  - id: pickup-point
    title: At a pickup point
    image: images/adab77bcc43a3d0d0e12866398c1898f54d8782a2f615585765d9f5fee98cbce.webp
    when: The parcel waits to be collected
  - id: delivered
    title: Delivered
    image: images/04d0456da597b17f5af84d579e59b10c01cffa0dd1cc6c57e16f69100b9f1d57.webp
    when: The parcel was handed over
  - id: delayed
    title: Delayed
    image: images/ce5804c0fc651e582efe7fbceef0fb4353bacb578c13e01e87d6292709d617e1.webp
    when: The carrier has moved the delivery date
  - id: offline
    title: Offline
    image: images/7863680255b97ad17511e54e837ef42d87ae29fa5de004794f5971d73f10bb5a.webp
    when: There is no connection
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
