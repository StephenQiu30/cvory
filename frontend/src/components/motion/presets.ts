// Props for the vendored React Bits components. Replay keys belong to the interaction.
export const motion = {
  showcase: { distance: 32, duration: 0.65, initialOpacity: 0.4 },
  heading: { trigger: "mount", distance: 12, duration: 0.36, initialOpacity: 0.65 },
  section: { trigger: "mount", distance: 8, duration: 0.3, initialOpacity: 0.65 },
  switch: { trigger: "mount", duration: 0.22, initialOpacity: 0.65 },
  sample: { trigger: "mount", duration: 0.3, blur: 3 },
  panel: { trigger: "mount", distance: 4, duration: 0.18, initialOpacity: 0.72 },
  feedback: { trigger: "mount", duration: 0.16, initialOpacity: 0.72 },
} as const;
