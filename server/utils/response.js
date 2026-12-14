// server/utils/response.js
"use strict";

function json(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

function ok(res, data) {
  json(res, 200, { ok: true, data });
}

function created(res, data) {
  json(res, 201, { ok: true, data });
}

function error(res, statusCode, message) {
  json(res, statusCode, { ok: false, error: message });
}

module.exports = { json, ok, created, error };
