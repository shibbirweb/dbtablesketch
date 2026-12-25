// Code whose relationships stand in every place, for the tests of Relationships in code (CM-13), in
// Vitest and Playwright.

/** A library with Separate: two relationships can go into their column, and two cannot. */
export const libraryCode = `// The library
Table authors {
  id   int [pk] // the key
  mentor_id int
}

Table books {
  id int [pk]
  author_id int [not null] // written by
  editor_id int
  seller_id int
}

Ref: authors.mentor_id > authors.id
Ref: books.author_id > authors.id

// Checked in May
Ref: books.editor_id > authors.id
Ref: books.seller_id > authors.id [delete: cascade]
`;

/** The same with In the column: every other line as it was. */
export const libraryCodeInColumns = `// The library
Table authors {
  id   int [pk] // the key
  mentor_id int [ref: > authors.id]
}

Table books {
  id int [pk]
  author_id int [not null, ref: > authors.id] // written by
  editor_id int
  seller_id int
}


// Checked in May
Ref: books.editor_id > authors.id
Ref: books.seller_id > authors.id [delete: cascade]
`;
