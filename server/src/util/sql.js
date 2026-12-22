// Escapes LIKE wildcards so user text matches literally.
export const likeEscape = s => s.replace(/[\\%_]/g, c => '\\' + c);
