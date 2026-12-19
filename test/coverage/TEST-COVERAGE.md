# 全量需求测试覆盖

> 由 `node test/coverage/check-test-coverage.mjs` 生成。✅ 精确测试；🔵 静态策略；✍️ 人工待验收；🟠 只是套件级映射，不得当作已完成。

汇总：共 76 条 · ✅ verified 58 · 🔵 static 5 · ✍️ manual 0 · 🟡 partial 0 · 🟠 suite-only 13 · ❌ gap 0

| SR | 状态 | 精确测试证据 | 负责套件 | 缺口 |
|---|---|---|---|---|
| SR-01.01 | ✅ verified | `plugins/mobile-link/test/cli-enroll.test.js`：`open enrollment works without an invite code` | `requirements`、`connector`、`relay-go`、`ui-connection` |  |
| SR-01.02 | ✅ verified | `plugins/mobile-link/test/cli-enroll.test.js`：`legacy invite codes are still accepted` | `requirements`、`connector` |  |
| SR-01.03 | ✅ verified | `plugins/mobile-link/test/state.test.js`：`mintPairCode posts to the prefixed relay` | `requirements`、`ios-dshkit`、`connector`、`relay-go`、`ui-connection` |  |
| SR-01.04 | ✅ verified | `ios/DSHMobile/DSHKit/Tests/DSHKitTests/LinkCarrierSocketLifecycleTests.swift`：`socket 自己断了` | `requirements`、`ios-dshkit` |  |
| SR-01.05 | ✅ verified | `plugins/mobile-link/test/plugin.test.js`：`GET /mobile-link/devices returns the full paired roster` | `requirements`、`connector`、`relay-go` |  |
| SR-01.06 | ✅ verified | `ios/DSHMobile/Modules/Features/Connection/Tests/DomainTests/ConnectionProfileTests.swift`：`test_only_the_direct_transport_avoids_the_relay` | `requirements`、`ui-connection` |  |
| SR-01.07 | ✅ verified | `test/acceptance/07-relay-reconnect.md`：`TC-MOB-93` | `requirements`、`ui-connection` |  |
| SR-01.08 | ✅ verified | `ios/DSHMobile/Modules/Features/Connection/Tests/DomainTests/ConnectionDomainStoreTests.swift`：`test_saved_profiles_round_trip_through_a_defaults_domain` | `requirements`、`ui-connection` |  |
| SR-01.09 | ✅ verified | `ios/DSHMobile/Modules/Features/Connection/Tests/DomainTests/ConnectionProfileTests.swift`：`test_the_state_flags_are_mutually_exclusive` | `requirements`、`ui-connection` |  |
| SR-01.10 | ✅ verified | `relay-go/internal/wsapi/wsapi_test.go`：`TestTheDeviceLimitIs4021OnTheWire` | `requirements`、`relay-go` |  |
| SR-01.11 | ✅ verified | `test/acceptance/11-connector-install-guide.md`：`TC-MOB-203` | `requirements`、`ui-connection`、`ui-guide` |  |
| SR-02.01 | ✅ verified | `ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/ChatModelTransportTests.swift`：`test_open_subscribes_to_the_session_the_summary_names` | `requirements`、`ios-dshkit`、`connector`、`ui-chat` |  |
| SR-02.02 | ✅ verified | `test/acceptance/14-background-resume.md`：`TC-MOB-206` | `requirements`、`ui-chat`、`ui-resume` |  |
| SR-02.03 | ✅ verified | `ios/DSHMobile/Modules/Core/Tests/HostEventHubTests.swift`：`test_a_waiting_prompt_is_promoted_and_kept_by_session` | `requirements`、`ios-dshkit`、`connector`、`ui-chat` |  |
| SR-02.04 | ✅ verified | `ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/ChatModelTransportTests.swift`：`test_send_puts_the_prompt_on_the_wire`<br>`ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/ChatModelTransportTests.swift`：`test_cancel_names_the_open_session` | `requirements`、`ios-modules`、`connector` |  |
| SR-02.05 | ✅ verified | `ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/ChatModelQueueTests.swift`：`test_a_queued_send_is_optimistic` | `requirements`、`ios-modules` |  |
| SR-02.06 | ✅ verified | `ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/SearchStateTests.swift`：`SearchStateTests` | `requirements`、`ios-modules` |  |
| SR-02.07 | ✅ verified | `ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/AttachmentLoadFailureTests.swift`：`AttachmentLoadFailureTests`<br>`ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/ComposerImagePolicyTests.swift`：`testOverPixelBudgetIsScaledUntilBothLimitsFit`<br>`ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/ChatModelImageSendTests.swift`：`testSendUploadsPreviewAndOriginalThenPromptsWithReceiptsInOrder`<br>`ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/ChatModelImageSendTests.swift`：`testSendAsFileAppendsTheFileReceiptAfterThePreview`<br>`test/acceptance/15-会话图片原图按需下载.md`：`TC-MOB-144`<br>`test/acceptance/18-手机发送图片保留原图.md`：`TC-MOB-147` | `requirements`、`connector`、`doubao-image` |  |
| SR-02.08 | ✅ verified | `ios/DSHMobile/DSHMobileTests/SessionAlertsTests.swift`：`testTurnEndRequestCarriesSessionRouteAndIdentifier`<br>`ios/DSHMobile/Modules/Features/Sessions/Tests/DomainTests/SessionListGroupingTests.swift`：`testFormalSessionExcludesLooseSubagentAndArchived`<br>`plugins/mobile-link/test/session-scope.test.js`：`子会话不是正式会话` | `requirements`、`ios-app-unit`、`relay-go` |  |
| SR-02.09 | ✅ verified | `ios/DSHMobile/DSHMobileTests/SessionAlertsTests.swift`：`testSameEventUsesTheSameIdentifier` | `requirements`、`ios-app-unit` |  |
| SR-02.10 | ✅ verified | `ios/DSHMobile/DSHMobileUITests/WorkspaceHTMLPreviewTests.swift`：`testRenderedPreviewIsPresent` | `requirements`、`ios-modules`、`ui-chat`、`ui-html-preview` |  |
| SR-02.11 | ✅ verified | `ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/AttachmentLoadFailureTests.swift`：`AttachmentLoadFailureTests`<br>`ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/AttachmentImageVariantsTests.swift`：`testAvailableLookupBecomesReadyWithoutDownloadingBytes`<br>`ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/AttachmentImageVariantsTests.swift`：`testMissingCleanedAndUnsupportedAllBecomeUnavailableAndAreNotRetried`<br>`ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/AttachmentImageVariantsTests.swift`：`testNothingIsRequestedUntilTheUserAsks`<br>`plugins/mobile-link/test/image-variants.test.js`：`原图元数据：有 / 没有 / 对象被清理 三态分明`<br>`test/acceptance/15-会话图片原图按需下载.md`：`TC-MOB-144`<br>`test/acceptance/16-旧图片显示原图不可用.md`：`TC-MOB-145`<br>`test/acceptance/17-相册未授权保存提示.md`：`TC-MOB-146`<br>`test/acceptance/18-手机发送图片保留原图.md`：`TC-MOB-147`<br>`ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/AttachmentImageVariantsTests.swift`：`testSavingDownloadsOnDemandAndNeverFallsBackToPreview`<br>`test/acceptance/19-未查看原图直接保存.md`：`TC-MOB-149` | `requirements` |  |
| SR-02.12 | ✅ verified | `ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/ChatModelProcessFoldTests.swift`：`test_a_completed_turn_folds_on_the_model_surface`<br>`plugins/mobile-link/test/fold-summary.test.js`：`assistant 图文回答` | `requirements`、`ios-modules`、`ui-chat` |  |
| SR-02.13 | ✅ verified | `ios/DSHMobile/Modules/Features/Sessions/Tests/DomainTests/SessionListCreateVisibilityTests.swift`：`test_created_session_is_visible_before_the_host_lists_it` | `requirements`、`ios-modules` |  |
| SR-02.14 | ✅ verified | `ios/DSHMobile/Modules/Features/Sessions/Tests/DomainTests/SessionListCombinationTests.swift`：`test_archiving_the_session_that_is_open` | `requirements`、`ios-modules` |  |
| SR-02.15 | ✅ verified | `ios/DSHMobile/Modules/Features/Sessions/Tests/DomainTests/SessionListDigestActivityTests.swift`：`test_j_an_incremental_digest_keeps_the_child_counts`<br>`ios/DSHMobile/Modules/Features/Sessions/Tests/DomainTests/SessionListGroupingTests.swift`：`testHeadlineWaitingCountExcludesLooseSessions` | `requirements`、`ios-modules` |  |
| SR-02.16 | ✅ verified | `ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/TranscriptProcessFoldQuestionRecordTests.swift`：`test_collapsed_turn_keeps_the_answer_record_visible`<br>`ios/DSHMobile/DSHKit/Tests/DSHKitTests/QuestionRecordTests.swift`：`test_decode_record_pairs_questions_and_answers_in_order`<br>`plugins/mobile-link/test/question-record.test.js`：`概要 v2：作答记录独立下发` | `requirements` |  |
| SR-02.17 | ✅ verified | `test/acceptance/20-打开会话首帧不跳位置.md`：`TC-MOB-207`<br>`ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/ChatModelTailHoldTests.swift`：`test_a_finished_summary_does_not_trust_a_stale_open_cache` | `requirements`、`ui-chat` |  |
| SR-02.18 | 🟠 suite-only | — | `requirements` | 只有套件级映射，未逐测试 |
| SR-02.19 | 🟠 suite-only | — | `requirements`、`connector` | 只有套件级映射，未逐测试 |
| SR-03.01 | ✅ verified | `ios/DSHMobile/Modules/Features/Files/Tests/DomainTests/WorkspaceFilesModelTests.swift`：`test_the_root_listing_asks_for_dot` | `requirements`、`ios-dshkit`、`connector` |  |
| SR-03.02 | ✅ verified | `ios/DSHMobile/Modules/Features/Files/Tests/DomainTests/GitModelTests.swift`：`GitModelTests` | `requirements`、`ios-dshkit`、`connector` |  |
| SR-03.03 | ✅ verified | `ios/DSHMobile/Modules/Features/Files/Tests/DomainTests/WorkspaceFilesModelTests.swift`：`test_a_file_reads_page_by_page` | `requirements`、`ios-modules`、`ui-files` |  |
| SR-03.04 | ✅ verified | `ios/DSHMobile/DSHKit/Tests/DSHKitTests/RelayFileTransferTests.swift`：`downloadLands` | `requirements`、`ios-modules`、`ui-files` |  |
| SR-03.05 | ✅ verified | `ios/DSHMobile/DSHKit/Tests/DSHKitTests/OutgoingFilesTests.swift`：`OutgoingFilesTests` | `requirements`、`ios-modules`、`connector` |  |
| SR-03.06 | ✅ verified | `test/acceptance/08-text-wrap.md`：`TC-MOB-204` | `requirements`、`ui-files` |  |
| SR-04.01 | 🔵 static | `test/coverage/release-policy.test.mjs`：`user-facing docs offer TestFlight` | `requirements`、`scripts`、`policy-static` | 静态策略检查 |
| SR-04.02 | ✅ verified | `scripts/release/ota-version.test.mjs`：`构建号是北京时间` | `requirements`、`scripts`、`release-plan` |  |
| SR-04.03 | 🔵 static | `test/coverage/release-policy.test.mjs`：`TestFlight submission is the default` | `requirements`、`scripts`、`policy-static` | 静态策略检查 |
| SR-04.04 | ✅ verified | `scripts/dev/plugin-hmr.test.mjs`：`status 变 on`<br>`plugins/mobile-link/test/hotplug.test.js`：`disabling the plugin takes every route with it`<br>`scripts/dev/check-plugin-hotplug.mjs`：`没有模块顶层定时器` | `requirements` |  |
| SR-04.05 | 🟠 suite-only | — | `requirements` | 只有套件级映射，未逐测试 |
| SR-04.06 | 🟠 suite-only | — | `requirements` | 只有套件级映射，未逐测试 |
| SR-05.01 | ✅ verified | `ios/DSHMobile/Modules/Features/Feedback/Tests/DomainTests/FeedbackDraftLengthTests.swift`：`FeedbackDraftLengthTests` | `requirements`、`mail` |  |
| SR-05.02 | ✅ verified | `ios/DSHMobile/Modules/Features/Feedback/Tests/DomainTests/FeedbackCenterTests.swift`：`FeedbackCenterTests` | `requirements`、`ios-modules`、`mail` |  |
| SR-05.03 | ✅ verified | `ios/DSHMobile/Modules/Features/Feedback/Tests/DomainTests/FeedbackAttachmentLoaderTests.swift`：`FeedbackAttachmentLoaderTests` | `requirements`、`mail` |  |
| SR-05.04 | ✅ verified | `ios/DSHMobile/Modules/Features/Feedback/Tests/DomainTests/FeedbackAccountScopeTests.swift`：`test_switching_scope_swaps_mirror_unread_and_read_state_without_mixing`<br>`ios/DSHMobile/Modules/Features/Feedback/Tests/DomainTests/FeedbackAccountScopeTests.swift`：`test_inflight_response_from_old_scope_cannot_overwrite_new_scope`<br>`mail/tests/test_team_isolation.py`：`test_a_ticket_does_not_cross_accounts`<br>`mail/tests/test_team_isolation.py`：`test_an_anonymous_thread_ticket_is_still_usable_from_an_account` | `requirements` |  |
| SR-06.01 | ✅ verified | `test/acceptance/13-settings-permission.md`：`TC-MOB-205` | `requirements`、`ios-modules`、`ui-settings-permission` |  |
| SR-06.02 | ✅ verified | `ios/DSHMobile/Modules/Features/Settings/Tests/DomainTests/SettingsCredentialTests.swift`：`test_credential_writes_require_a_connected_settings_host` | `requirements`、`ios-modules` |  |
| SR-06.03 | ✅ verified | `ios/DSHMobile/DSHMobileUITests/SettingsCacheClearTests.swift`：`testClearCacheShowsTheClearedState` | `requirements`、`ios-modules`、`policy-static` |  |
| SR-06.04 | ✅ verified | `test/acceptance/06-about.md`：`TC-UI-103` | `requirements`、`ios-app-unit` |  |
| SR-06.05 | ✅ verified | `scripts/dev/check-diagnostics.test.mjs`：`agent-secret` | `requirements`、`ios-modules` |  |
| SR-06.06 | ✅ verified | `ios/DSHMobile/Modules/Core/Tests/UpdateCheckerTests.swift`：`test_a_newer_published_build_raises_the_banner` | `requirements`、`ios-modules` |  |
| SR-07.01 | ✅ verified | `test/acceptance/09-ipad-layout.md`：`TC-IPAD-09` | `requirements`、`ui-ipad`、`ios-build` |  |
| SR-08.01 | ✅ verified | `ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/ChatModelDisruptionTests.swift`：`test_reopening_the_same_session_folds_its_replayed_records_once`<br>`test/acceptance/07-relay-reconnect.md`：`TC-MOB` | `requirements`、`ios-modules` |  |
| SR-08.02 | ✅ verified | `ios/DSHMobile/DSHKit/Tests/DSHKitTests/RelayFileTransferTests.swift`：`shortDownloadIsRejected`<br>`ios/DSHMobile/DSHKit/Tests/DSHKitTests/WorkspaceFileCacheTests.swift`：`testExistingDropsDebrisWhenTheSizeDisagrees`<br>`ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/AttachmentImageVariantsTests.swift`：`testHashMismatchFailsWithoutBecomingReadyOrWritingTheCache`<br>`ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/AttachmentImageVariantsTests.swift`：`testTruncatedOriginalIsRejectedEvenWhenTheChunkSaysEOF`<br>`ios/DSHMobile/Modules/Features/Chat/Tests/DomainTests/AttachmentImageVariantsTests.swift`：`testChunkRequestsAreKeyedByThePreviewAttachmentId` | `requirements`、`ios-dshkit`、`relay-go` |  |
| SR-08.03 | ✅ verified | `relay-go/internal/wsapi/wsapi_test.go`：`TestRevokedDeviceTokenCannotOpenASocket` | `requirements`、`relay-go` |  |
| SR-08.04 | ✅ verified | `relay-go/internal/hub/opacity_test.go`：`TestFramePayloadDoesNotEnterRelayLogs`<br>`scripts/dev/check-diagnostics.test.mjs`：`agent-secret`<br>`scripts/verify/check-relay-tls.mjs`：`plain` | `requirements`、`relay-go`、`scripts` |  |
| SR-08.05 | ✅ verified | `ios/DSHMobile/DSHMobileUITests/PerformanceBaselineTests.swift`：`testLongTextScrollHitches`<br>`test/performance/check-performance.mjs`：`p95` | `requirements`、`performance` |  |
| SR-08.06 | ✅ verified | `ios/DSHMobile/DSHMobileTests/SessionAlertsTests.swift`：`testTurnEndRequestCarriesSessionRouteAndIdentifier`<br>`relay-go/internal/wsapi/wsapi_test.go`：`TestANotifyFrameOverTheAgentSocketOnlyPushesTheOfflineDevice`<br>`scripts/verify/check-apns.mjs`：`push-test` | `requirements`、`ios-app-unit` |  |
| SR-08.07 | 🟠 suite-only | — | `requirements` | 只有套件级映射，未逐测试 |
| SR-08.08 | ✅ verified | `relay-go/internal/monitor/monitor_test.go`：`TestPlannedReconnectNeverAlerts`<br>`relay-go/internal/monitor/monitor_test.go`：`TestFlappingIsReportedOncePerDayPerAgent`<br>`relay-go/internal/monitor/monitor_test.go`：`TestTheMiddlewareDoesNotAlertOnHostOffline`<br>`plugins/mobile-link/test/link.test.js`：`看门狗在非连接态用 4003` | `requirements` |  |
| SR-09.01 | ✅ verified | `ios/DSHMobile/DSHMobileUITests/LocalizationSmokeTests.swift`：`testEachShippedLocaleAppearsAtRuntime` | `requirements`、`policy-i18n`、`ui-locale-smoke` |  |
| SR-09.02 | 🔵 static | `test/coverage/language-policy.test.mjs`：`permission descriptions exist` | `requirements`、`policy-i18n` | 静态策略检查 |
| SR-09.03 | 🔵 static | `test/coverage/language-policy.test.mjs`：`English UI values contain no Chinese`<br>`test/coverage/locale-parity.test.mjs`：`all shipped locales have the same Localizable key set` | `requirements`、`static-loc`、`policy-i18n`、`i18n-gate` | 静态策略检查 |
| SR-09.04 | ✅ verified | `ios/DSHMobile/DSHMobileTests/LocaleFormattingTests.swift`：`testGitShortDateIsNotTheOldFixedPattern`<br>`ios/DSHMobile/Modules/Features/Settings/Tests/DomainTests/SettingsValueTextTests.swift`：`test_number_text_and_pretty_print` | `requirements` |  |
| SR-09.05 | 🔵 static | `scripts/dev/check-localization.mjs`：`missing-key` | `requirements`、`i18n-gate` | 静态策略检查 |
| SR-09.06 | ✅ verified | `ios/DSHMobile/DSHMobileUITests/LocalizationSmokeTests.swift`：`testEachShippedLocaleAppearsAtRuntime` | `requirements`、`policy-i18n`、`ui-locale-smoke` |  |
| SR-10.01 | 🟠 suite-only | — | `requirements` | 只有套件级映射，未逐测试 |
| SR-10.02 | 🟠 suite-only | — | `requirements` | 只有套件级映射，未逐测试 |
| SR-10.03 | 🟠 suite-only | — | `requirements` | 只有套件级映射，未逐测试 |
| SR-10.04 | 🟠 suite-only | — | `requirements` | 只有套件级映射，未逐测试 |
| SR-10.05 | 🟠 suite-only | — | `requirements` | 只有套件级映射，未逐测试 |
| SR-10.06 | ✅ verified | `plugins/mobile-link/test/client-bundle.test.js`：`DSH 0.3：补齐三个目录流程占用并注册 directory.browser → browse.web 的统一入口` | `requirements` |  |
| SR-11.01 | 🟠 suite-only | — | `requirements` | 只有套件级映射，未逐测试 |
| SR-11.02 | 🟠 suite-only | — | `requirements` | 只有套件级映射，未逐测试 |
| SR-11.03 | 🟠 suite-only | — | `requirements` | 只有套件级映射，未逐测试 |
