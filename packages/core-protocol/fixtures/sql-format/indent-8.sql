-- Orders of a shop
CREATE TABLE orders (
        id BIGINT unsigned NOT NULL AUTO_INCREMENT,
        User_Id int,
        total decimal(10, 2) DEFAULT 0,
        PRIMARY KEY (id),
        Constraint paid CHECK (total >= 0)
);

Select
        u.Id,
        Count(*) AS orders,
        sum(o.total - o.discount) spent,
        CASE
                WHEN u.tier = 'gold' THEN upper(u.name)
                ELSE u.name
        END label
from
        users u
        LEFT JOIN orders o ON o.user_id = u.id
                AND o.total > 0
where
        u.state IN ('active', 'invited')
        and (
                u.created_at BETWEEN '2026-01-01' AND '2026-12-31'
                or u.id = 1
        ) /* this year */
group by
        u.id
order by
        spent DESC,
        u.id
limit 10; -- the best ones

INSERT INTO tags (id, name)
VALUES
        (1, 'new'),
        (2, 'sale');

UPDATE users
SET
        tier = 'gold',
        updated_at = NOW()
WHERE
        id IN (SELECT user_id FROM orders WHERE total > 1000);
