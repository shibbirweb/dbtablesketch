/**
 * Whether a dialect follows MySQL's rules for columns and names: `unsigned`, auto increment,
 * `datetime` with `CURRENT_TIMESTAMP` and `fk_` constraint names. MariaDB shares them all.
 */
export function usesMysqlRules(dialect: string | undefined): boolean {
  return dialect === "mysql" || dialect === "mariadb";
}
