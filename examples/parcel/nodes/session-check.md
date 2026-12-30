---
id: session-check
title: Is there a session?
kind: gate
flow: onboarding
status: inferred
source:
  - file: Parcel/App/SessionGate.swift
    platform: ios
exits:
  - to: parcel-list
    on: Launch the app
    when: signed-in
  - to: welcome
    on: Launch the app
    when: signed-out
---

Runs on every launch, before anything is drawn.
