const BASE_SCORES = { 3: 100, 4: 200, 5: 400 };

export function calculateScore(matchCount, cascadeLevel) {
  const base = BASE_SCORES[matchCount] || 100;
  const multiplier = 1 + (cascadeLevel - 1) * 0.5;
  return Math.floor(base * multiplier);
}

export function getStars(score, goal) {
  if (score >= goal * 2) return 3;
  if (score >= goal * 1.5) return 2;
  if (score >= goal) return 1;
  return 0;
}