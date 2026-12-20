export default {
  '*.{ts,tsx,js}': ['eslint --fix --max-warnings=0 --no-warn-ignored', 'prettier --write'],
  '*.{json,md,yaml,yml,css}': 'prettier --write',
};
