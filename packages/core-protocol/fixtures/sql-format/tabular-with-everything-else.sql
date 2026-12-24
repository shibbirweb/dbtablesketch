-- Orders of a shop
CREATE TABLE orders (
    id bigint unsigned NOT NULL AUTO_INCREMENT,
    user_id int,
    total decimal(10, 2) DEFAULT 0,
    PRIMARY KEY (id),
    CONSTRAINT paid CHECK (total>=0)
)
;


SELECT    u.id,
          COUNT(*) AS orders,
          SUM(o.total-o.discount) spent,
          CASE
              WHEN u.tier='gold' THEN UPPER(u.name)
              ELSE u.name
          END label
FROM      users u
LEFT JOIN orders o ON o.user_id=u.id AND
          o.total>0
WHERE     u.state IN ('active', 'invited') AND
          (
              u.created_at BETWEEN '2026-01-01' AND '2026-12-31' OR
              u.id=1
          ) /* this year */
GROUP BY  u.id
ORDER BY  spent DESC,
          u.id
LIMIT     10
; -- the best ones


INSERT INTO tags (id, name)
VALUES    (1, 'new'),
          (2, 'sale')
;


UPDATE    users
SET       tier='gold',
          updated_at=NOW()
WHERE     id IN (
              SELECT    user_id
              FROM      orders
              WHERE     total>1000
          )
;
