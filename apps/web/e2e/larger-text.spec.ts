import { expect, test } from './test';

const animal = (index: number) =>
  `/animals/00000003-0000-4000-8000-${String(index).padStart(12, '0')}`;
const PREGNANT = animal(1);
const INSEMINATED = animal(2);
const NURSING_COW = animal(3);
const OPEN = animal(4);
const CALF = animal(5);
const LEFT = animal(7);

const SCREENS = [
  '/',
  '/search',
  '/search?in=notes',
  '/animals',
  '/animals/new',
  '/animals/pick-mother',
  '/events',
  '/events/due',
  '/events/waiting',
  '/events/calved',
  '/events/nursing',
  '/events/exits',
  '/events/latest',
  '/settings',
  '/settings/farm-name',
  '/settings/farm-photo',
  PREGNANT,
  INSEMINATED,
  OPEN,
  LEFT,
  `${NURSING_COW}?tab=notes`,
  `${NURSING_COW}?tab=offspring`,
  `${NURSING_COW}?tab=family`,
  `${NURSING_COW}?tab=history`,
  `${NURSING_COW}/father`,
  `${PREGNANT}/calving`,
  `${PREGNANT}/exit`,
  `${PREGNANT}/note`,
  `${OPEN}/notebook`,
  `${OPEN}/notebook/insemination`,
  `${OPEN}/notebook/pregnancy`,
  `${OPEN}/notebook/calving`,
  `${OPEN}/notebook/weaning`,
  `${OPEN}/record/insemination`,
  `${OPEN}/record/existing-pregnancy`,
  `${OPEN}/record/photo`,
  `${INSEMINATED}/record/pregnancy`,
  `${PREGNANT}/record/pregnancy-loss`,
  `${CALF}/record/weaning`,
  `${PREGNANT}/photos/00000005-0000-4000-8000-000000000000`,
];

/** Runs in the page: the buttons with more text than room, and whether the page moves sideways. */
const cutOff = () => {
  const buttons = [...document.querySelectorAll('a, button, label')];
  const cut = buttons.filter(
    ({ scrollWidth, clientWidth, scrollHeight, clientHeight }) =>
      clientWidth > 0 && (scrollWidth > clientWidth + 1 || scrollHeight > clientHeight + 1),
  );
  const { scrollWidth, clientWidth } = document.documentElement;
  return [
    ...cut.map(({ textContent }) => textContent),
    ...(scrollWidth > clientWidth ? ['the whole page'] : []),
  ];
};

for (const address of SCREENS) {
  test(`nothing is cut off with the text at 200% in ${address}`, async ({ page }) => {
    await page.goto(address);

    await page.addStyleTag({ content: 'html { font-size: 200%; }' });

    expect(await page.evaluate(cutOff)).toEqual([]);
  });
}
