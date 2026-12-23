// One word for each rule of Rails' list (`inflections.rb`, 8.1), with the singular Rails gives, and
// the tables of Mastodon's schema.rb that it writes foreign keys to without a `column:`.
// `rails_singulars.rs` tests the same ones.
import { expect, test } from "vitest";

import { singularOf } from "./rails-singulars";

const singulars: Record<string, string> = {
  users: "user",
  user: "user",
  Orders: "Order",
  categories: "category",
  soliloquies: "soliloquy",
  days: "day",
  order_statuses: "order_status",
  status: "status",
  aliases: "alias",
  alias: "alias",
  addresses: "address",
  address: "address",
  boxes: "box",
  branches: "branch",
  dishes: "dish",
  buses: "bus",
  bus: "bus",
  shoes: "shoe",
  tomatoes: "tomato",
  photos: "photo",
  data: "datum",
  media: "medium",
  news: "news",
  analyses: "analysis",
  analysis: "analysis",
  bases: "basis",
  databases: "database",
  parentheses: "parenthesis",
  theses: "thesis",
  crises: "crisis",
  testes: "testis",
  axes: "axis",
  wives: "wife",
  caves: "cafe",
  halves: "half",
  wharves: "wharf",
  archives: "archive",
  natives: "native",
  movies: "movie",
  matrices: "matrix",
  vertices: "vertex",
  indices: "index",
  mice: "mouse",
  oxen: "ox",
  quizzes: "quiz",
  octopi: "octopus",
  viri: "virus",
  people: "person",
  salespeople: "salesperson",
  men: "man",
  children: "child",
  sexes: "sex",
  moves: "move",
  zombies: "zombie",
  series: "series",
  tv_series: "tv_series",
  equipment: "equipment",
  sheep: "sheep",
  "": "",
  // Mastodon's.
  accounts: "account",
  statuses: "status",
  custom_filters: "custom_filter",
  media_attachments: "media_attachment",
  tags: "tag",
  web_push_subscriptions: "web_push_subscription",
};

test("IM-10.5 a table's name becomes singular as Rails makes it", () => {
  for (const [word, singular] of Object.entries(singulars)) {
    expect(singularOf(word), word).toBe(singular);
  }
});
