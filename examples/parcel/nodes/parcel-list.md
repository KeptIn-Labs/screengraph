---
id: parcel-list
title: Parcel list
kind: screen
flow: tracking
status: verified
visibility: public
aliases:
  - home
source:
  - file: Parcel/List/ParcelListView.swift
    preview: With parcels
    platform: ios
  - file: app/src/main/java/com/example/parcel/ParcelListScreen.kt
    platform: android
owner: tracking-team
depends_on:
  - parcels-api
links:
  - title: Design of the parcel list
    url: https://example.com/design/parcel-list
meta:
  analytics-screen: parcel_list
states:
  - id: empty
    title: No parcels
    image: images/d9940007b1b6b4a0a45528b0bd7d58d1401df98bc4bfa77b6d018cf2fb102372.webp
    when: The account has no parcel yet
  - id: with-parcels
    title: With parcels
    image: images/92193c6d5c411044f074cac5d0a8b34efa6178859d2fde7c2032ac3b9cb005d7.webp
    when: has-parcels
    variants:
      - theme: dark
        image: images/f63149017faf08ef700675a9ee47ca4af84b280cbcbb40be7f4815ed73ac5c5b.webp
exits:
  - to: parcel-detail
    on: Tap a parcel
    when: has-parcels
    status: verified
---

Home of the app. Parcels are sorted by the expected delivery date, delivered ones last.
