'use strict';

const express = require('express');
const { createPrecompressedStaticMiddleware } = require('./precompressed-static');
const { createStaticCacheOptions } = require('./cache-policy');

const RELEASE_STATIC_ROUTER_PASS = 'v732-dynamic-release-static-pass';

function createDynamicReleaseStaticMiddleware(releaseStateService) {
  if (!releaseStateService || typeof releaseStateService.resolvePublicDirForRequest !== 'function') {
    throw new Error('createDynamicReleaseStaticMiddleware requires releaseStateService');
  }
  const cache = new Map();

  function middlewareFor(root) {
    let entry = cache.get(root);
    if (entry) return entry;
    entry = {
      precompressed:createPrecompressedStaticMiddleware(root),
      plain:express.static(root, createStaticCacheOptions())
    };
    cache.set(root, entry);
    return entry;
  }

  return function dynamicReleaseStatic(req, res, next) {
    const selection = releaseStateService.resolvePublicDirForRequest(req);
    const root = selection && selection.publicDir;
    if (!root) return next();
    res.setHeader('X-TXT-Reader-Asset-Build', selection.build || '');
    const entry = middlewareFor(root);
    return entry.precompressed(req, res, function onPrecompressedMiss(error) {
      if (error) return next(error);
      return entry.plain(req, res, next);
    });
  };
}

module.exports = {
  RELEASE_STATIC_ROUTER_PASS,
  createDynamicReleaseStaticMiddleware
};
