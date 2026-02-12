const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { isHostAllowed } = require('../server/services/ckanClient');

describe('SSRF allowlist', function () {

  it('should allow govdata.de', function () {
    assert.equal(isHostAllowed('https://www.govdata.de/ckan/api/3/action/package_search'), true);
  });

  it('should allow Hamburg Transparenzportal', function () {
    assert.equal(isHostAllowed('https://suche.transparenz.hamburg.de/api/3/action/package_search'), true);
  });

  it('should allow daten.berlin.de', function () {
    assert.equal(isHostAllowed('https://daten.berlin.de/some/resource.csv'), true);
  });

  it('should block arbitrary hosts', function () {
    assert.equal(isHostAllowed('https://evil.com/steal-data'), false);
  });

  it('should block localhost', function () {
    assert.equal(isHostAllowed('http://localhost:8080/admin'), false);
  });

  it('should block internal IPs', function () {
    assert.equal(isHostAllowed('http://192.168.1.1/admin'), false);
    assert.equal(isHostAllowed('http://10.0.0.1/secret'), false);
    assert.equal(isHostAllowed('http://127.0.0.1:3000/'), false);
  });

  it('should block file:// protocol', function () {
    assert.equal(isHostAllowed('file:///etc/passwd'), false);
  });

  it('should handle malformed URLs', function () {
    assert.equal(isHostAllowed('not-a-url'), false);
    assert.equal(isHostAllowed(''), false);
    assert.equal(isHostAllowed(null), false);
  });

  it('should block subdomain spoofing attempts', function () {
    assert.equal(isHostAllowed('https://www.govdata.de.evil.com/'), false);
    assert.equal(isHostAllowed('https://govdata.de.attacker.com/'), false);
  });
});
