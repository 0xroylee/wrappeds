/**
 * Chinese with a Latin name in it, «改用 Safari 或 Chrome 打開»: the spaces beside a name are not places to break a
 * line, only the one before «或» is. The words are drawn as written.
 */
export const unbroken = (text: string) => text.replace(/ (?!或)/g, '\u00a0');
