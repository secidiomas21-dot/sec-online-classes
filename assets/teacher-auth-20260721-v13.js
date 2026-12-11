(() => {
  'use strict';

  const STORAGE_KEY = 'sec-teacher-access-v37';
  const PASSWORD_HASH = 'e6a8a379ed47e996cce7613a38ddbd077840ed18028b2ec718b0b99cfa60a16c';

  async function sha256(value) {
    const data = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }

  function isAuthorized() {
    return sessionStorage.getItem(STORAGE_KEY) === 'granted';
  }

  async function validate(password) {
    if (!password) return false;
    return (await sha256(password)) === PASSWORD_HASH;
  }

  function grant() {
    sessionStorage.setItem(STORAGE_KEY, 'granted');
  }

  function clear() {
    sessionStorage.removeItem(STORAGE_KEY);
  }

  window.SEC_TEACHER_AUTH = { isAuthorized, validate, grant, clear };
})();
