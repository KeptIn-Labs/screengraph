---
id: sign-in
title: Sign in
kind: screen
flow: onboarding
status: verified
depends_on:
  - auth-api
states:
  - id: empty
    title: Empty form
    image: images/5ed2846175cc70e840c579734f17b1b239093f407ae0149fb601ff89e5978d30.webp
  - id: error
    title: Rejected
    image: images/a1511e7a4b6a79d8b11dc46a91fa01b3833abc72e0d4019fee63b3a596c0bec5.webp
    when: The email or password is wrong
exits:
  - to: notifications-permission
    on: Tap Sign in
    when: The email and password are correct
    status: verified
  - to: welcome
    on: Tap Back
    kind: back
    status: verified
---
