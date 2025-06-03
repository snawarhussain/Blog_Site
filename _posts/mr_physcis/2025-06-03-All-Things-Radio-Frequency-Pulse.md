---
title: "Simulating RF Pulses and Rotating B₁ Fields in MRI: From Biot–Savart to Quadrature Coils"
layout: single
classes: wide

excerpt: "A hands-on deep dive into RF excitation physics in MRI — including birdcage coil modeling, rotating field synthesis, B₁⁺ efficiency, and visualizing RF pulses using Biot–Savart simulations and envelope modulation."
header:
  overlay_image: /assets/images/mri_cover_rf.png
  overlay_filter: 0.25 # subtle overlay for text readability
  caption: "Simulated transverse rotating B₁ field in an 8-rung quadrature RF coil."

tags:
  - RF Coil Design
  - MRI
  - Biot–Savart
  - B₁ Field
  - Quadrature Excitation
  - PyVista
  - RF Pulse
  - Biophysics
  - Complex Field Decomposition
  - B1+


head_scripts:
  - https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js

seo:
  title: "Simulating RF Pulses and Rotating B₁ Fields in MRI with Python and Biot–Savart"
  description: "Explore how time-varying RF fields are generated using birdcage-style coils and phase-controlled excitation in MRI. Learn how to simulate, animate, and analyze rotating B₁⁺ fields, envelope-modulated pulses, and field decomposition using Biot–Savart law and PyVista."
  keywords:
    - MRI RF Coil
    - B₁ Field Simulation
    - Biot–Savart Law
    - B₁⁺ and B₁⁻ Decomposition
    - Quadrature Excitation
    - RF Pulse Envelope
    - MRI Physics
    - PyVista MRI
    - Magnetic Resonance
    - Biophysics
---

<div class="notebook-content">
  {% include_relative /htmls/all_things_RF_test_dark_better_no_emoji.html %}
</div>
<!-------  C I T A T I O N  B O X  ----->
<div style="
     background:#111;                       /* dark panel */
     border:1px solid #444;
     border-radius:8px;
     padding:1.2rem;
     margin:2rem 0;
     font-family:monospace;
     color:#ddd;
     position:relative;">

  <span style="
        position:absolute;
        top:-0.8rem; left:1rem;
        background:#111; padding:0 0.4rem;
        font-size:0.8rem; letter-spacing:0.05em;
        color:#f4d03f;">CITE&nbsp;THIS&nbsp;POST</span>

<pre style="white-space:pre-wrap; overflow:auto; margin:0;">
@misc{hussain2025rfpulse,
  author       = {Snawar Hussain},
  title        = {Simulating RF Pulses and Rotating B₁ Fields in MRI: From Biot–Savart to Quadrature Coils},
  year         = {2025},
  howpublished = {\url{https://snawarhussain.com/simulating-rf-pulses}},
  note         = {Accessed: {{ "now" | date: "%Y-%m-%d" }}}
}
</pre>

  <!-- Optional helper line -->
  <p style="
    margin: 0 1rem 1rem 1rem; font-size: 0.8rem; color: #aaa;
    text-align: right;">Copy &nbsp;⇧⌘C&nbsp;/&nbsp;Ctrl-C</p>
</div>
<!-------  /citation box  ----->
