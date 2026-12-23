// The words are Rails' own examples and one for each rule of its list (`inflections.rb`, 8.1), with
// the plural Rails gives. `rails_plurals.rs` tests the same ones.
import { describe, expect, test } from "vitest";

import { pluralOf } from "./rails-plurals";

const plurals: Record<string, string> = {
  user: "users",
  users: "users",
  Order: "Orders",
  category: "categories",
  day: "days",
  y: "ys",
  soliloquy: "soliloquies",
  order_status: "order_statuses",
  alias: "aliases",
  address: "addresses",
  box: "boxes",
  branch: "branches",
  dish: "dishes",
  bus: "buses",
  buffalo: "buffaloes",
  tomato: "tomatoes",
  photo: "photos",
  datum: "data",
  medium: "media",
  media: "media",
  analysis: "analyses",
  wife: "wives",
  giraffe: "giraffes",
  half: "halves",
  shelf: "shelves",
  archive: "archives",
  hive: "hives",
  matrix: "matrices",
  vertex: "vertices",
  index: "indices",
  mouse: "mice",
  mice: "mice",
  computer_mouse: "computer_mouses",
  ox: "oxen",
  oxen: "oxen",
  fox: "foxes",
  quiz: "quizzes",
  axis: "axes",
  testis: "testes",
  octopus: "octopi",
  virus: "viri",
  viri: "viri",
  person: "people",
  salesperson: "salespeople",
  people: "people",
  man: "men",
  human: "humen",
  child: "children",
  children: "children",
  sex: "sexes",
  move: "moves",
  zombie: "zombies",
  news: "news",
  equipment: "equipment",
  information: "information",
  "user-information": "user-information",
  user_information: "user_informations",
  series: "series",
  police: "police",
  Person: "People",
  "": "",
};

describe("pluralOf", () => {
  for (const [word, plural] of Object.entries(plurals)) {
    test(`IM-10.4 ${word || "no word"} is ${plural || "no word"}`, () => {
      expect(pluralOf(word)).toBe(plural);
    });
  }
});
