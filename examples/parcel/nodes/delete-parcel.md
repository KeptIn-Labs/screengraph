---
id: delete-parcel
title: Delete parcel
kind: dialog
flow: tracking
status: draft
states:
  - id: default
    image: images/d39444367c2db44342a3b62235261d77c3326593a50000dbf87e589175550ff2.webp
exits:
  - to: parcel-list
    on: Tap Delete
  - to: parcel-detail
    on: Tap Cancel
    kind: back
---

Missing: what the user sees when the deletion fails.
