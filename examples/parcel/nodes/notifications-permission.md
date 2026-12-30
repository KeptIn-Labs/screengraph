---
id: notifications-permission
title: Notifications permission
kind: system
flow: onboarding
status: inferred
depends_on:
  - push-notifications
states:
  - id: default
    image: images/958125b21c3fcb2bf20527be92dcd312e64af137361ef9d7b5e0d3160a1c50fe.webp
exits:
  - to: parcel-list
    on: Tap Allow
  - to: parcel-list
    on: Tap Don't allow
    kind: skip
---
