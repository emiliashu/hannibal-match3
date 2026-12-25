export function calculateScore(matchCount, cascadeLevel) {
  const multiplier = 1 + (cascadeLevel - 1) * 0.5;
  return Math.floor(matchCount * 100 * multiplier);
}

export function getStars(score, goal) {
  if (score >= goal * 2) return 3;
  if (score >= goal * 1.5) return 2;
  if (score >= goal) return 1;
  return 0;
}
