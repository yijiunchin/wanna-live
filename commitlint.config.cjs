module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'scope-enum': [2, 'always', ['site', 'app', 'docs', 'api', 'db', 'ai', 'care', 'finance', 'brand', 'deliverables', 'ci', 'repo', 'aidlc', 'deps']],
  },
};
