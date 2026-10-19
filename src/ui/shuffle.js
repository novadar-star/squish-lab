/**
 * Picks a random combination that always differs from the current one in both
 * squishy and filling, so every tap sounds new. Half the time it keeps the squishy's
 * own signature color; otherwise it picks a swatch.
 */
export function pickShuffle(current, { squishies, fillings, swatches }, random = Math.random) {
  const pick = (list, avoid) => {
    const options = list.filter((v) => v !== avoid);
    return options[Math.floor(random() * options.length)];
  };
  const type = pick(Object.keys(squishies), current.type);
  const filling = pick(Object.keys(fillings), current.filling);
  const color = random() < 0.5 ? squishies[type].color : pick(swatches, squishies[type].color);
  return { type, filling, color };
}
