// Read only after all preceding editor writes in this origin have settled.
module.exports = (page) =>
  page.evaluate(() =>
    navigator.locks.request('cvory:drafts:write', () =>
      localStorage.getItem('cvory:v1:drafts')
    )
  );
