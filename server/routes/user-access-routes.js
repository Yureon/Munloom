const { createAsyncSafeRouter } = require('../utils/async-route');
const {
  TXT_READER_MULTI_LIBRARY_API_ACL_PASS,
  getUserLibraryAccessFromRequest,
  getSessionFromRequest,
  filterLibraryByAccess
} = require('../services/library-access-service');

const TXT_READER_MULTI_USER_ACCESS_SNAPSHOT_PASS = 'v491-user-access-folder-mutation-snapshot-pass';
const TXT_READER_MULTI_FULL_SEARCH_PERMISSION_SNAPSHOT_PASS = 'v551-user-full-search-permission-snapshot-pass';
const TXT_READER_MULTI_METADATA_ACCESS_PERMISSION_SNAPSHOT_PASS = 'v588-user-metadata-access-permission-snapshot-pass';
const TXT_READER_MULTI_LAZY_ACCESS_ID_SNAPSHOT_PASS = 'v612-lazy-access-id-snapshot-pass';
const TXT_READER_MULTI_TRASH_ACCESS_PERMISSION_SNAPSHOT_PASS = 'v711-user-trash-access-permission-snapshot-pass';
const {
  TXT_READER_MULTI_SYSTEM_UPDATE_PERMISSION_PASS,
  hasUsableLibraryAccess,
  systemUpdateAuthorizationForSession
} = require('../services/system-update-permission-service');

function createUserAccessRouter(options = {}) {
  const { sessionStore, accountService, libraryService, releaseStateService = null, requireSameOrigin = (_req,_res,next)=>next(), requireCsrf = (_req,_res,next)=>next(), checkApiWriteLimit = null, setNoStore = () => {} } = options;
  if (!sessionStore || !accountService || !libraryService) {
    throw new Error('createUserAccessRouter requires sessionStore/accountService/libraryService');
  }
  const router = createAsyncSafeRouter();
  router.get('/system-update/authorization', (req, res) => {
    setNoStore(res);
    const session = getSessionFromRequest(req, sessionStore);
    const authorization = systemUpdateAuthorizationForSession(session, accountService);
    const status = session ? 200 : 401;
    const release = releaseStateService && typeof releaseStateService.status === 'function' ? releaseStateService.status() : null;
    return res.status(status).json({
      ok:authorization.allowed,
      allowed:authorization.allowed,
      reason:authorization.reason,
      libraryAccessAllowed:authorization.libraryAccessAllowed,
      metadataAccessAllowed:authorization.metadataAccessAllowed,
      activeBuild:release && release.activeBuild || '',
      pendingBuild:authorization.allowed && release ? (release.pendingBuild || '') : '',
      packageBuild:release && release.packageBuild || '',
      updateAvailable:!!(authorization.allowed && release && release.pendingBuild && release.pendingBuild !== release.activeBuild),
      releasePass:release && release.pass || '',
      pass:TXT_READER_MULTI_SYSTEM_UPDATE_PERMISSION_PASS
    });
  });

  router.post('/system-update/activate', requireSameOrigin, requireCsrf, (req, res) => {
    setNoStore(res);
    const session = getSessionFromRequest(req, sessionStore);
    const authorization = systemUpdateAuthorizationForSession(session, accountService);
    if (!authorization.allowed) {
      return res.status(session ? 403 : 401).json({
        ok:false,
        error:'system_update_permission_required',
        reason:authorization.reason,
        pass:TXT_READER_MULTI_SYSTEM_UPDATE_PERMISSION_PASS
      });
    }
    if (!releaseStateService || typeof releaseStateService.activatePending !== 'function') {
      return res.status(503).json({ ok:false, error:'release_state_unavailable' });
    }
    if (typeof checkApiWriteLimit === 'function') {
      const allowedWrite = checkApiWriteLimit(req, 'system-update-activate', 6, 60 * 1000);
      if (!allowedWrite) {
        return res.status(429).set('Retry-After', '60').json({ ok:false, error:'rate_limited' });
      }
    }
    try {
      const targetBuild = String(req.body && req.body.build || '');
      const result = releaseStateService.activatePending({
        targetBuild,
        actor:session && (session.userId || session.kind) || 'unknown'
      });
      return res.json({
        ...result,
        systemUpdatePermissionPass:TXT_READER_MULTI_SYSTEM_UPDATE_PERMISSION_PASS
      });
    } catch (error) {
      const code = String(error && error.code || 'SYSTEM_UPDATE_ACTIVATION_FAILED');
      const statusCode = code === 'PENDING_RELEASE_MISMATCH' ? 409 : code === 'PENDING_RELEASE_HEALTH_FAILED' ? 503 : code === 'RELEASE_ACTIVATION_ROLLED_BACK' ? 503 : 500;
      return res.status(statusCode).json({
        ok:false,
        error:code.toLowerCase(),
        message:String(error && error.message || 'system update activation failed'),
        health:error && error.health || null,
        release:releaseStateService.status(),
        systemUpdatePermissionPass:TXT_READER_MULTI_SYSTEM_UPDATE_PERMISSION_PASS
      });
    }
  });

  router.get('/user-access/snapshot', async (req, res) => {
    setNoStore(res);
    try {
      const auth = getUserLibraryAccessFromRequest(req, { sessionStore, accountService });
      if (!auth.ok) {
        return res.status(auth.status || 403).json({
          ok: false,
          error: auth.error || 'reader_user_session_required'
        });
      }
      const accountSnapshot = typeof accountService.getUserAccessSnapshot === 'function'
        ? accountService.getUserAccessSnapshot(auth.session.userId)
        : null;
      const folderMutationAccess = typeof accountService.getUserFolderMutationAccess === 'function'
        ? accountService.getUserFolderMutationAccess(auth.session.userId)
        : { moveFolders: [], deleteFolders: [] };
      const appPermissions = accountSnapshot && accountSnapshot.appPermissions
        ? accountSnapshot.appPermissions
        : (typeof accountService.getUserAppPermissions === 'function'
          ? accountService.getUserAppPermissions(auth.session.userId)
          : { fullSearch: true, metadataAccess: false });
      const allNovelsAccessible = String(auth.access && auth.access.mode || '') === 'all';
      const trashAccessAllowed = hasUsableLibraryAccess(auth.access)
        && ((Array.isArray(folderMutationAccess.moveFolders) && folderMutationAccess.moveFolders.length > 0)
          || (Array.isArray(folderMutationAccess.deleteFolders) && folderMutationAccess.deleteFolders.length > 0));
      let totalNovelCount = null;
      let accessibleNovelCount = null;
      let accessibleNovelIds = null;
      const includeNovelIds = String(req.query?.includeNovelIds || '') === '1';
      if (allNovelsAccessible) {
        const cacheStatus = typeof libraryService.getCacheStatus === 'function' ? libraryService.getCacheStatus() : null;
        const cachedCount = Number(cacheStatus && cacheStatus.libraryCache && cacheStatus.libraryCache.count);
        const cacheBuildCount = Number(cacheStatus && cacheStatus.libraryCache && cacheStatus.libraryCache.buildCount);
        if (Number.isFinite(cachedCount) && Number.isFinite(cacheBuildCount) && cacheBuildCount > 0) totalNovelCount = accessibleNovelCount = Math.max(0, cachedCount);
      } else if (includeNovelIds) {
        const library = typeof libraryService.getLibraryCachedForRequestAsync === 'function'
          ? await libraryService.getLibraryCachedForRequestAsync()
          : typeof libraryService.getLibraryCachedAsync === 'function'
            ? await libraryService.getLibraryCachedAsync()
            : libraryService.getLibraryCached();
        const filtered = filterLibraryByAccess(library, auth.access);
        totalNovelCount = Array.isArray(library) ? library.length : 0;
        accessibleNovelCount = filtered.length;
        accessibleNovelIds = filtered.map(novel => novel && novel.id).filter(Boolean);
      }
      return res.json({
        ok: true,
        pass: TXT_READER_MULTI_USER_ACCESS_SNAPSHOT_PASS,
        aclPass: TXT_READER_MULTI_LIBRARY_API_ACL_PASS,
        userId: auth.session.userId,
        accessVersion: accountSnapshot ? accountSnapshot.accessVersion : 1,
        libraryAccess: auth.access,
        folderMutationAccess,
        appPermissions,
        fullSearchAllowed: appPermissions.fullSearch !== false,
        metadataAccessAllowed: appPermissions.metadataAccess === true,
        trashAccessAllowed,
        trashPermissionPass:TXT_READER_MULTI_TRASH_ACCESS_PERMISSION_SNAPSHOT_PASS,
        systemUpdateAllowed:hasUsableLibraryAccess(auth.access) && appPermissions.metadataAccess === true,
        systemUpdatePermissionPass:TXT_READER_MULTI_SYSTEM_UPDATE_PERMISSION_PASS,
        permissionPass: TXT_READER_MULTI_FULL_SEARCH_PERMISSION_SNAPSHOT_PASS,
        metadataPermissionPass: TXT_READER_MULTI_METADATA_ACCESS_PERMISSION_SNAPSHOT_PASS,
        totalNovelCount,
        accessibleNovelCount,
        allNovelsAccessible,
        accessSignature:`${auth.session.userId}:${accountSnapshot ? accountSnapshot.accessVersion : 1}:${String(auth.access && auth.access.mode || 'none')}`,
        accessibleNovelIds,
        accessibleNovelIdsIncluded:Array.isArray(accessibleNovelIds),
        lazyAccessIdSnapshotPass:TXT_READER_MULTI_LAZY_ACCESS_ID_SNAPSHOT_PASS
      });
    } catch (error) {
      console.error(error);
      return res.status(503).json({
        ok: false,
        error: 'internal_server_error',
        message: 'library unavailable'
      });
    }
  });
  return router;
}

module.exports = {
  TXT_READER_MULTI_USER_ACCESS_SNAPSHOT_PASS,
  TXT_READER_MULTI_FULL_SEARCH_PERMISSION_SNAPSHOT_PASS,
  TXT_READER_MULTI_METADATA_ACCESS_PERMISSION_SNAPSHOT_PASS,
  TXT_READER_MULTI_LAZY_ACCESS_ID_SNAPSHOT_PASS,
  TXT_READER_MULTI_TRASH_ACCESS_PERMISSION_SNAPSHOT_PASS,
  TXT_READER_MULTI_SYSTEM_UPDATE_PERMISSION_PASS,
  hasUsableLibraryAccess,
  systemUpdateAuthorizationForSession,
  createUserAccessRouter
};
