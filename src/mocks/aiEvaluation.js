// Design-only example. Not collected from JetRover or from an experiment.
export const MOCK_AI_EVALUATION = Object.freeze({
  source: 'MOCK',
  comparison: Object.freeze({
    before: Object.freeze({ fpr: 0.20, fnr: 0.08, alarmDelaySeconds: 0.4 }),
    after: Object.freeze({ fpr: 0.08, fnr: 0.07, alarmDelaySeconds: 2.4 }),
  }),
  detector: Object.freeze({ precision: null, recall: null, map: null }),
});
