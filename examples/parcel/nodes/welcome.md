---
id: welcome
title: Welcome
kind: screen
flow: onboarding
status: verified
states:
  - id: default
    image: images/cc3c1998213a2f78cd51db41eb6eee97a19c104721d0252b5f63c18617cb7215.webp
exits:
  - to: sign-in
    on: Tap Get started
    status: verified
  - to: parcel-list
    on: Tap Continue as guest
    kind: skip
    status: verified
---

First screen for a user without a session. A guest can add parcels, but they stay on the device.
