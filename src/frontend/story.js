export const chapters = ['Two months', 'Later', 'Last week', 'Reality check', 'Friprep'];
export const chapterLabels = ['60 DAYS', 'LATER', '7 DAYS', 'RIGHT NOW', 'FRIPREP'];
export const daysRemaining = progress => Math.max(7, Math.round(60 - Math.min(1, Math.max(0, progress) / .78) * 53));

export function storyBeat(stage, progress, score) {
  const goal = String(score);
  if (stage === 1) {
    if (progress < .64) return { id: 'two-months', eyebrow: 'YOUR SAT IS TWO MONTHS AWAY', lines: ['Two months.', 'Plenty of time.'], note: `${goal} is the goal. You don't feel rushed.`, align: 'center' };
    return { id: 'school', eyebrow: 'THEN SCHOOL GETS BUSY', lines: ['It starts', 'piling up.'], note: 'Tests, homework, and assignments all need your time.', align: 'left' };
  }
  if (stage === 2) {
    if (progress < .78) return { id: 'later', eyebrow: 'SAT PREP KEEPS GETTING PUSHED BACK', lines: ['"I\'ll do it', 'later."'], note: "There's always something due first.", align: 'left' };
    return { id: 'suddenly', eyebrow: 'AND THEN YOU CHECK THE DATE', lines: ['Later never', 'comes.'], note: 'Now the SAT is next week.', align: 'center' };
  }
  if (stage === 3) {
    if (progress < .38) return { id: 'grind', eyebrow: '7 DAYS LEFT', lines: ['Time to', 'cram.'], note: "You'll stay up late and catch up.", align: 'left' };
    return { id: 'promise', eyebrow: 'YOU TELL YOURSELF', lines: ['"One hard week.', `${goal}. Easy."`], note: "You just have to try harder this time.", align: 'center' };
  }
  if (stage === 4) {
    if (progress < .3) return { id: 'bullshit', eyebrow: 'COME ON', lines: ["That's", 'Bullsh*t.'], note: "You've had this conversation before.", align: 'center', shock: true };
    if (progress < .64) return { id: 'catch-up', eyebrow: `${goal} WILL TAKE PRACTICE`, lines: ["One week won't", 'fix two months.'], note: "Start before you're desperate to catch up.", align: 'center' };
    return { id: 'commitment', eyebrow: 'FRIPREP', lines: ['We can help.', 'You have to show up.'], note: "Friprep can't do the work for you.", align: 'center' };
  }
  return { id: 'friprep', eyebrow: 'FRIPREP', lines: ['Start with', 'Friprep.'], note: `${goal} is the goal. Start studying today.`, align: 'left' };
}

// Small trackpad reversals near a phrase boundary should not repeatedly swap it.
export function stableStoryBeat(stage, progress, score, previousId) {
  const next = storyBeat(stage, progress, score);
  if (stage !== 4) return next;
  if (previousId === 'catch-up' && next.id === 'commitment' && progress < .68) return storyBeat(4, .5, score);
  if (previousId === 'commitment' && next.id !== 'commitment' && progress > .60) return storyBeat(4, .8, score);
  if (previousId === 'bullshit' && next.id === 'catch-up' && progress < .33) return storyBeat(4, 0, score);
  if (previousId === 'catch-up' && next.id === 'bullshit' && progress > .27) return storyBeat(4, .5, score);
  return next;
}
