/** Buckets between date labels, counted back from the newest: six hours, a week, or two weeks. */
export const labelEvery = (count: number) => {
  if (count <= 7) {
    return 1;
  }
  if (count <= 24) {
    return 6;
  }
  return count <= 31 ? 7 : 14;
};
