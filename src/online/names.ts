/**
 * Runner names: two words and a figure, never typed by anyone, so there is nothing to moderate and
 * nobody gives away who they are. The service keeps and checks only the number a name stands for.
 *
 * The number is a place in these lists: never reorder or remove a word, or players change name.
 * Every word was read against every other: none is rude, or an insult or a body in any pairing.
 */
const FIRST =
  `Quiet Swift Brisk Nimble Steady Lucky Sunny Misty Frosty Windy Cosmic Solar Lunar Amber Cobalt Copper
  Coral Crimson Golden Indigo Jade Silver Teal Violet Scarlet Bold Brave Bright Calm Clever Crisp Daring
  Early Gentle Glad Grand Honest Humble Jolly Keen Kind Lively Merry Mighty Modest Neat Noble Patient
  Polite Rapid Sharp Silent Sleek Spry Stellar Sturdy Tidy Vivid Warm Wise Zesty Alpine Autumn Polar`.split(
    /\s+/,
  );
const SECOND =
  `Heron Falcon Otter Badger Lynx Marten Osprey Plover Puffin Raven Robin Sparrow Starling Wren Kestrel Kite
  Lark Finch Gecko Hare Ibex Jackdaw Koala Lemur Magpie Marmot Meteor Comet Nebula Orbit Quasar Pulsar
  Planet Rocket Beacon Lantern Compass Anchor Arrow Bridge Canyon Cedar Cloud Cricket Delta Dolphin Dragonfly
  Ember Fjord Glacier Harbour Island Juniper Maple Meadow Panda Pebble Pepper Ripple River Summit Thistle
  Thunder Tiger`.split(/\s+/);
/** The figure after the words: 10 to 99. */
const FROM = 10,
  FIGURES = 90;

export const NAME_WORDS = [FIRST, SECOND] as const;
export const NAME_COUNT = FIRST.length * SECOND.length * FIGURES;

export function nameOf(n: number): string {
  const figure = n % FIGURES,
    pair = Math.floor(n / FIGURES);
  const a = FIRST[Math.floor(pair / SECOND.length)],
    b = SECOND[pair % SECOND.length];
  return a && b && Number.isInteger(n) ? `${a} ${b} ${figure + FROM}` : 'Runner';
}
