// Package monitor 是"异常"与"反复断开"的收集器：按类别去重、限量，写进告警队列
// 等投递（原 Python 实现里 monitor 与 alert-dispatch 的合并）。
//
// 为什么要有这个包（2026-10-17 事故）：
//
//	中转把每一帧发给手机前都要按 UTF-8 数字节计费。连接器送来的一帧里有一个被切开
//	的 emoji（落单的 UTF-16 代理项），编码抛异常，整条 agent 链路随之断开；手机重连
//	再被同一帧打死，于是永远停在"连接中"。24 小时里这件事发生了 143 次、连接器断了
//	702 次，**一条告警都没有**——直到用户自己发来反馈。运维是从 systemd 日志里翻出来的。
//
// 所以这里的判据不是"有没有异常"，而是"**有没有出现过我们没见过的异常**"：
//
//	新类别 → 立刻上报；同类别的后续出现只累计次数，默认 24 小时内不再打扰。
//	抖动（同一台电脑在窗口内反复断开）算一个类别，同一个窗口只报一次。
//
// 三条硬约束（它跑在转发进程里，不能变成负担）：
//
//  1. 热路径零开销：只有异常栈、agent 断开、坏字符这三个时刻会被调用；HTTP 中间件
//     正常路径上只是把 ResponseWriter 包一层。
//  2. 绝不 panic：所有写入都包了错误处理，监控坏掉最多少一条告警，不能让请求或
//     转发跟着失败。
//  3. 不写正文：告警里只有类别、位置、次数、上下文片段；用户内容不进运维通道。
//
// 投递不在这里：本包只把告警追加到 `<alert_dir>/alerts.jsonl`，由 admin 的
// alert-dispatch 子命令取走并投到我们的信箱。中转进程因此不必持有任何发信凭据，
// 发信失败也不会影响它。
package monitor

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log/slog"
	"math"
	"net/http"
	"os"
	"path/filepath"
	"runtime/debug"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/jayantTang/DSH_Mobile/relay-go/internal/apierr"
	"github.com/jayantTang/DSH_Mobile/relay-go/internal/dlp"
	"github.com/jayantTang/DSH_Mobile/relay-go/internal/reqctx"
)

// 队列与状态文件的固定名字（与 Python 版同一个目录、同一组文件）。
const (
	QueueName = "alerts.jsonl"
	TakenName = "alerts.taken.jsonl"
	StateName = "state.json"
)

// MaxQueueBytes 是队列文件的自我上限。超过就停止追加（只留日志），
// 免得磁盘被一条重复异常写满。
const MaxQueueBytes = 4 * 1024 * 1024

// stateVersion 是落盘状态文件的版本。改结构时递增，读到不认识的版本就当没有状态重来。
const stateVersion = 1

// Options 是构造一个收集器的全部输入；零值取与 Python 一样的默认值。
type Options struct {
	AlertDir string
	Logger   *slog.Logger
	Clock    func() time.Time

	RenotifyAfter    time.Duration
	MaxAlertsPerHour int
	MaxAlertsPerDay  int
	FlapWindow       time.Duration
	FlapThreshold    int
	// FlapRenotify 是同一台主机两次抖动告警之间的最小间隔。
	//
	// 抖动是持续状态，不是一个个新事件：按窗口重报会把一次事故刷成几十封，
	// 而且每封都标"新类别"（2026-11-13 实测：14 天 82 条抖动告警里 72 条来自
	// 同一台主机；2026-11-15 复核后把重报间隔改为 24 小时）。
	FlapRenotify           time.Duration
	SurrogateSamplesPerDay int
}

// Record 是一行告警队列（alerts.jsonl）。
//
// 字段顺序与 Python 版一致：运维会用两版文件做对照，键序不同只会制造噪声。
type Record struct {
	TS                       int64          `json:"ts"`
	Key                      string         `json:"key"`
	Kind                     string         `json:"kind"`
	Title                    string         `json:"title"`
	Summary                  string         `json:"summary"`
	Details                  map[string]any `json:"details"`
	Count                    int            `json:"count"`
	OccurrencesInWindow      int            `json:"occurrencesInWindow"`
	SuppressedSinceLastAlert int            `json:"suppressedSinceLastAlert"`
	NewCategory              bool           `json:"newCategory"`
}

// categoryState 是某一类别的累计状态（state.json 里 categories 的一项）。
type categoryState struct {
	Count     int     `json:"count"`
	FirstTS   float64 `json:"firstTs"`
	LastTS    float64 `json:"lastTs"`
	AlertedTS float64 `json:"alertedTs"`
}

// stateFile 是 state.json 的形状；categories 的键是类别键。
type stateFile struct {
	Version          int                      `json:"version"`
	SavedAt          int64                    `json:"savedAt"`
	Categories       map[string]categoryState `json:"categories"`
	SurrogateSamples map[string]int           `json:"surrogateSamples"`
}

// AgentDisconnect 是一次连接器断开的现场。
//
// 告警要回答的不是"断了吗"，而是"谁关的"：关闭码 1000 是连接器计划内停止或重连，
// 4003/4004 是连接器的看门狗/心跳自愈失败，1001 是中转（心跳判定、顶替、撤销）
// 主动关，1006 是没走关闭握手的异常断开。
// 缺了这一位，"连接反复断开"只能说明抖，定位不到责任方。
// ClientIP 是前置后面的真实客户端地址（socket 对端在部署里永远是前置的回环地址）。
type AgentDisconnect struct {
	AgentID          string
	Name             string
	CloseCode        int
	CloseReason      string
	ConnectorVersion string
	HostVersion      string
	ClientIP         string
	Lifetime         time.Duration
	// LastInboundAge 是断开那一刻距离最后一条入站帧的时长：心跳判死的链路通常是
	// 一两分钟，连接器主动重连的通常只有几秒——这是区分两者的第二个证据。
	LastInboundAge time.Duration
}

// SurrogateEvent 是一次"上游送来了落单代理项"的现场。
//
// 定位这件事只需要回答三个问题：哪台连接器（版本）、哪类帧、坏字符卡在帧的什么位置。
// 前两个早先只靠 agentId 猜，版本根本没进告警——2026-11 的抽样里 81% 来自一台
// Windows 连接器，是不是某个已发布版本切坏了字符串，只有版本号能回答。
type SurrogateEvent struct {
	AgentID          string
	DeviceID         string
	FrameType        string
	ConnectorVersion string
	HostVersion      string
	ClientIP         string
	Damage           dlp.SurrogateDamage
}

// StreamDrop 是一次"流式帧背压丢弃满了一个窗口"的现场。
//
// 只有"丢了多少"回答不了任何事：要看队列是被字节撑满还是被条数撑满、对端多久没读、
// 这条连接一共丢了多少。这些数字在 WARN 日志里都有，告警里没有，于是收到告警的人
// 还得登服务器翻日志——那正是这一步要消掉的动作。
type StreamDrop struct {
	Link            string
	DroppedInWindow int64
	TotalDropped    int64
	QueueDepth      int
	QueuedBytes     int64
	ByteLimit       int64
	LastInboundAge  time.Duration
}

// ControlDrop 是一次"可丢控制帧被背压吃掉"的现场。
type ControlDrop struct {
	Link           string
	FrameType      string
	QueueDepth     int
	QueuedBytes    int64
	LinkDrops      int64
	LastInboundAge time.Duration
}

// flapEvent 是窗口内的一次断开：时刻 + 关闭码。
type flapEvent struct {
	at   float64
	code int
}

// Monitor 是按类别去重的告警收集器。
//
// AlertDir 为空 = 关闭：所有方法退化成空操作，行为与没有本包时逐字一致。
type Monitor struct {
	alertDir string
	log      *slog.Logger
	clock    func() time.Time

	renotifyAfter   time.Duration
	maxPerHour      int
	maxPerDay       int
	flapWindow      time.Duration
	flapThreshold   int
	flapRenotify    time.Duration
	surrogateSample int

	mu         sync.Mutex
	seen       map[string]categoryState
	alertTimes []float64
	suppressed int
	flaps      map[string][]flapEvent
	// flapPending 是"还没进过告警的断开次数"：每次断开都加一，进告警时取走。
	// 累计次数必须等于真实断开数，不能等于"第几个窗口"。
	flapPending      map[string]int
	surrogateSamples map[int64]int
	stateDirty       bool
}

// New 建一个收集器；AlertDir 为空时是禁用实例。
//
// 零值字段取与 Python 构造函数一样的默认值。FromEnv 不走这里的默认值：环境变量写明
// 0 时要按 Python 的夹取规则处理（每小时上限夹到 1、样本数夹到 0），不能悄悄变成默认值。
func New(options Options) *Monitor {
	if options.RenotifyAfter == 0 {
		options.RenotifyAfter = 24 * time.Hour
	}
	if options.MaxAlertsPerHour == 0 {
		options.MaxAlertsPerHour = 6
	}
	if options.MaxAlertsPerDay == 0 {
		options.MaxAlertsPerDay = 40
	}
	if options.FlapWindow == 0 {
		// 抖动窗口只用来抓“重连风暴”：300 秒 5 次在正常使用（换网、宿主短重连）
		// 也会出现；60 秒 5 次意味着平均 12 秒断一次，才是需要人处理的异常。
		options.FlapWindow = 60 * time.Second
	}
	if options.FlapThreshold == 0 {
		options.FlapThreshold = 5
	}
	if options.FlapRenotify == 0 {
		options.FlapRenotify = 24 * time.Hour
	}
	if options.SurrogateSamplesPerDay == 0 {
		options.SurrogateSamplesPerDay = 20
	}
	return newMonitor(options)
}

// newMonitor 只做夹取，不补默认值；FromEnv 与 New 共用这一条构造路径。
func newMonitor(options Options) *Monitor {
	logger := options.Logger
	if logger == nil {
		logger = slog.Default()
	}
	clock := options.Clock
	if clock == nil {
		clock = time.Now
	}
	m := &Monitor{
		alertDir: options.AlertDir, log: logger, clock: clock,
		renotifyAfter:    maxDuration(0, options.RenotifyAfter),
		maxPerHour:       maxInt(1, options.MaxAlertsPerHour),
		maxPerDay:        maxInt(1, options.MaxAlertsPerDay),
		flapWindow:       maxDuration(time.Second, options.FlapWindow),
		flapThreshold:    maxInt(1, options.FlapThreshold),
		flapRenotify:     maxDuration(0, options.FlapRenotify),
		surrogateSample:  maxInt(0, options.SurrogateSamplesPerDay),
		seen:             map[string]categoryState{},
		flaps:            map[string][]flapEvent{},
		flapPending:      map[string]int{},
		surrogateSamples: map[int64]int{},
	}
	if m.enabled() {
		m.loadState()
	}
	return m
}

// FromEnv 按环境变量配置；DLP_ALERT_DIR 缺省 = 关闭。
func FromEnv(getenv func(string) string, logger *slog.Logger) *Monitor {
	if getenv == nil {
		getenv = os.Getenv
	}
	number := func(name string, fallback float64) float64 {
		raw := strings.TrimSpace(getenv(name))
		if raw == "" {
			return fallback
		}
		parsed, err := strconv.ParseFloat(raw, 64)
		if err != nil {
			return fallback
		}
		return parsed
	}
	alertDir := getenv("DLP_ALERT_DIR")
	if alertDir == "" {
		// 空 = 关闭：这时不必再解析任何数值，行为与没有本包时逐字一致。
		return newMonitor(Options{AlertDir: "", Logger: logger})
	}
	// 与 Python 的构造函数夹取口径一致（int() 截断，然后 max(0/1, ...)）。
	return newMonitor(Options{
		AlertDir: alertDir,
		Logger:   logger,
		RenotifyAfter: time.Duration(
			math.Max(0, number("DLP_ALERT_RENOTIFY_HOURS", 24)) * float64(time.Hour)),
		MaxAlertsPerHour: maxInt(1,
			int(math.Trunc(number("DLP_ALERT_MAX_PER_HOUR", 6)))),
		MaxAlertsPerDay: maxInt(1,
			int(math.Trunc(number("DLP_ALERT_MAX_PER_DAY", 40)))),
		FlapWindow: time.Duration(
			math.Max(1, number("DLP_ALERT_FLAP_WINDOW_S", 60)) * float64(time.Second)),
		FlapThreshold: maxInt(1,
			int(math.Trunc(number("DLP_ALERT_FLAP_THRESHOLD", 5)))),
		FlapRenotify: time.Duration(
			math.Max(0, number("DLP_ALERT_FLAP_RENOTIFY_HOURS", 24)) * float64(time.Hour)),
		SurrogateSamplesPerDay: maxInt(0,
			int(math.Trunc(number("DLP_ALERT_SURROGATE_SAMPLES", 20)))),
	})
}

// Enabled 报告告警是否开启。
func (m *Monitor) Enabled() bool { return m != nil && m.enabled() }

func (m *Monitor) enabled() bool { return m != nil && m.alertDir != "" }

// QueuePath 是队列文件路径（禁用时返回空串）。
func (m *Monitor) QueuePath() string {
	if !m.Enabled() {
		return ""
	}
	return filepath.Join(m.alertDir, QueueName)
}

// StatePath 是状态文件路径（禁用时返回空串）。
func (m *Monitor) StatePath() string {
	if !m.Enabled() {
		return ""
	}
	return filepath.Join(m.alertDir, StateName)
}

// Describe 是启动日志那一行用的运维口径（不含用户数据）。
func (m *Monitor) Describe() map[string]any {
	if !m.Enabled() {
		return map[string]any{"enabled": false}
	}
	m.mu.Lock()
	known := len(m.seen)
	m.mu.Unlock()
	return map[string]any{
		"enabled":           true,
		"alertDir":          m.alertDir,
		"renotifyHours":     math.RoundToEven(m.renotifyAfter.Hours()*100) / 100,
		"maxPerHour":        m.maxPerHour,
		"maxPerDay":         m.maxPerDay,
		"flapWindowSeconds": m.flapWindow.Seconds(),
		"flapThreshold":     m.flapThreshold,
		"flapRenotifyHours": math.RoundToEven(m.flapRenotify.Hours()*100) / 100,
		"knownCategories":   known,
	}
}

// ── 取数入口（都是热路径上的"顺便"，必须便宜且不 panic）──────────────────

// NoteException 记录一个没人处理的异常。同类型 + 同一处调用点 = 同一类别。
//
// 位置取自本函数的调用点（Go 的 error 不携带栈；这里要的是"这次错误在哪里被
// 观察到"，与 Python 的 traceback 最内层落在同一处代码）。
func (m *Monitor) NoteException(err error, path, source string) {
	if !m.Enabled() || err == nil {
		return
	}
	m.noteException(err, path, source, captureStack(3))
}

// noteException 是带显式栈的实现（测试与内部调用用）。
func (m *Monitor) noteException(err error, path, source string, stack []uintptr) {
	defer m.guard("note an exception")
	place, frames := classify(stack, false)
	typeName := shortType(err)
	summary := truncateRunes(fmt.Sprintf("%s: %v", typeName, err), 300)
	summary = strings.ReplaceAll(summary, "\n", " ")
	source = defaultSource(source)
	subject := path
	if subject == "" {
		subject = source
	}
	m.record(categoryKey(typeName, place), recordInput{
		kind:    "exception",
		title:   fmt.Sprintf("中转异常：%s @ %s", typeName, place),
		summary: fmt.Sprintf("%s → %s", subject, summary),
		details: map[string]any{
			"source": source, "path": path, "place": place, "frames": frames,
		},
	})
}

// NotePanic 记录一个被 recover 的 panic；stack 由调用方在 defer 里取。
//
// requestID 是这次请求的关联 ID（为空时省略），运维据此把告警与访问日志对上；
// stackText 是完整栈的前若干行，只进告警详情，不进普通日志（普通日志由中间件
// 自己写一条带完整栈的 ERROR）。
func (m *Monitor) NotePanic(recovered any, method, path, requestID string,
	stack []uintptr, stackText string) {
	if !m.Enabled() || recovered == nil {
		return
	}
	defer m.guard("note a panic")
	place, frames := classify(stack, true)
	typeName := shortType(recovered)
	summary := truncateRunes(fmt.Sprintf("%s: %v", typeName, recovered), 300)
	summary = strings.ReplaceAll(summary, "\n", " ")
	details := map[string]any{
		"source": "http", "method": method, "path": path, "place": place, "frames": frames,
	}
	if requestID != "" {
		details["requestId"] = requestID
	}
	if stackText != "" {
		details["stack"] = truncateRunes(stackText, 2000)
	}
	m.record(categoryKey(typeName, place), recordInput{
		kind:    "exception",
		title:   fmt.Sprintf("中转异常：%s @ %s", typeName, place),
		summary: fmt.Sprintf("%s → %s", path, summary),
		details: details,
	})
}

// NoteHTTPStatus 记录一个 5xx 响应。
//
// Python 版只记未处理异常；DESIGN §8 要求 Go 版把 5xx 也纳入可观测性，所以这是有意的
// 扩展。类别按"状态码 + 方法 + 路径"归：同一个端点的 5xx 只在首次（或 24 小时后）
// 打扰一次，不同端点互不掩盖。requestId 是首次那条告警的关联 ID。
func (m *Monitor) NoteHTTPStatus(method, path, requestID string, status int) {
	if !m.Enabled() || status < 500 {
		return
	}
	defer m.guard("note an HTTP status")
	place := method + " " + path
	typeName := fmt.Sprintf("HTTP%d", status)
	details := map[string]any{
		"source": "http", "method": method, "path": path, "status": status,
	}
	if requestID != "" {
		details["requestId"] = requestID
	}
	m.record(categoryKey(typeName, place), recordInput{
		kind:    "exception",
		title:   fmt.Sprintf("中转异常：HTTP %d @ %s", status, place),
		summary: fmt.Sprintf("%s %s → status %d", method, path, status),
		details: details,
	})
}

// NoteAgentDisconnect 记录一条 agent 链路断了。窗口内断够次数才算"抖"。
//
// 类别键只按主机（`flap:<agentId>`），不带窗口序号：抖动是同一台主机的持续状态，
// 不是每个窗口一个新事件。同一台主机两次告警至少隔 flapRenotify（默认 24 小时），
// 期间的断开只累计次数。这样一次持续数小时的事故是一封告警（累计 N 次），
// 而不是几十封都写着"新类别、累计 1 次"。
//
// 告警里必须带关闭码：没有它，"第 5 次断开"既可能是连接器自己每 2 分钟重连一轮，
// 也可能是中转心跳把静默链路判死，两种事要改的地方完全不同。
func (m *Monitor) NoteAgentDisconnect(disconnect AgentDisconnect) {
	if !m.Enabled() {
		return
	}
	defer m.guard("note a disconnect")
	m.mu.Lock()
	defer m.mu.Unlock()

	agentID := disconnect.AgentID
	now := m.nowSeconds()
	key := "flap:" + agentID
	// 计划内停止与重连（1000）不是故障：连接器用 4003/4004 报真正的自愈失败，
	// 中转不再把每次正常重连都算成"反复断开"（SR-08.08）。
	if isPlannedClose(disconnect.CloseCode) {
		m.endFlapEpisodeLocked(agentID, now, disconnect.Lifetime >= flapRecoveryWindow)
		return
	}
	// 一条连接正常存续满恢复窗口，说明上一轮事故已经过去：清零重来。
	m.endFlapEpisodeLocked(agentID, now, disconnect.Lifetime >= flapRecoveryWindow)
	window := append(m.flaps[agentID], flapEvent{at: now, code: disconnect.CloseCode})
	cutoff := now - m.flapWindow.Seconds()
	for len(window) > 0 && window[0].at < cutoff {
		window = window[1:]
	}
	m.flaps[agentID] = window
	// 每一次断开都是一次发生：这次不告警也要进累计，否则"累计 1 次"与事实不符。
	m.flapPending[agentID]++
	if len(window) < m.flapThreshold {
		return
	}

	occurrences := m.flapPending[agentID]
	m.flapPending[agentID] = 0
	display := disconnect.Name
	if display == "" {
		display = "agent"
	}
	details := map[string]any{
		"agentId": agentID, "name": disconnect.Name,
		"windowSeconds":       int(m.flapWindow.Seconds()),
		"disconnectsInWindow": len(window),
		"closeCodes":          countCloseCodes(window),
		"lastCloseCode":       disconnect.CloseCode,
		"lastLifetimeMs":      disconnect.Lifetime.Milliseconds(),
	}
	if disconnect.CloseReason != "" {
		details["lastCloseReason"] = disconnect.CloseReason
	}
	if disconnect.ClientIP != "" {
		details["clientIp"] = disconnect.ClientIP
	}
	if disconnect.ConnectorVersion != "" {
		details["connectorVersion"] = disconnect.ConnectorVersion
	}
	if disconnect.HostVersion != "" {
		details["hostVersion"] = disconnect.HostVersion
	}
	details["lastInboundAgeMs"] = disconnect.LastInboundAge.Milliseconds()
	m.recordLocked(key, recordInput{
		kind:        "flap",
		occurrences: occurrences,
		renotify:    m.flapRenotify,
		title:       "连接器反复断开",
		summary: fmt.Sprintf("%s（%s）在 %d 秒内断开 %d 次（%s），最近一次%s",
			display, agentID, int(m.flapWindow.Seconds()), len(window),
			describeCloseCodes(window), describeClose(disconnect.CloseCode,
				disconnect.CloseReason, disconnect.ClientIP)),
		details: details,
	}, now)
}

// isPlannedClose 报告关闭码是否表示连接器的计划内停止或重连。
//
// 1000 是唯一正常关闭：连接器面板停用、宿主重启/热更、用户主动重连都走它。
// 看门狗超时（4003）与心跳超时（4004）是自愈失败，属于异常，不能一起放过。
func isPlannedClose(code int) bool { return code == 1000 }

// flapRecoveryWindow 是"上一轮抖动已经过去"的判据：连接要正常存续满 5 分钟才算恢复。
//
// 它比抖动窗口（60 秒）长：一次 60 秒的空档不足以说明重连风暴结束，按窗口清计数
// 会让同一场事故被当成"恢复后又犯"反复告警。
const flapRecoveryWindow = 300 * time.Second

// endFlapEpisodeLocked 在连接已正常存续满恢复窗口时清掉上一轮抖动的计数与去重状态：
// 下一次异常是新一轮事故，应立即告警，而不是等 24 小时的重报窗口。
//
// 保留 seen 条目本身（不删类别），这样正文仍标"再次出现"而不是"新类别"。
func (m *Monitor) endFlapEpisodeLocked(agentID string, now float64, recovered bool) {
	if !recovered {
		return
	}
	delete(m.flaps, agentID)
	delete(m.flapPending, agentID)
	key := "flap:" + agentID
	entry, exists := m.seen[key]
	if !exists {
		return
	}
	entry.Count = 0
	entry.FirstTS = now
	entry.AlertedTS = 0
	m.seen[key] = entry
	m.stateDirty = true
}

// countCloseCodes 把窗口内的关闭码折成"码 → 次数"（告警详情用）。
func countCloseCodes(window []flapEvent) map[string]int {
	counts := map[string]int{}
	for _, event := range window {
		counts[strconv.Itoa(event.code)]++
	}
	return counts
}

// describeCloseCodes 按次数从多到少写窗口内的关闭码构成：
// "对端关闭 4 次、中转关闭 1 次"。顺序固定，告警文本才能被稳定对比。
func describeCloseCodes(window []flapEvent) string {
	counts := countCloseCodes(window)
	type row struct {
		code  int
		count int
	}
	rows := make([]row, 0, len(counts))
	for text, count := range counts {
		code, err := strconv.Atoi(text)
		if err != nil {
			continue
		}
		rows = append(rows, row{code: code, count: count})
	}
	sort.Slice(rows, func(i, j int) bool {
		if rows[i].count != rows[j].count {
			return rows[i].count > rows[j].count
		}
		return rows[i].code < rows[j].code
	})
	parts := make([]string, 0, len(rows))
	for _, item := range rows {
		parts = append(parts, fmt.Sprintf("%s %d 次", closeCodeLabel(item.code), item.count))
	}
	return strings.Join(parts, "、")
}

// describeClose 是"最近一次"那一句：关闭码 + 对端给的原因 + 客户端地址。
func describeClose(code int, reason, clientIP string) string {
	text := closeCodeLabel(code)
	if reason != "" {
		text += "（" + truncateRunes(reason, 60) + "）"
	}
	if clientIP != "" {
		text += "，客户端 " + clientIP
	}
	return text
}

// closeCodeLabel 把关闭码翻成责任方：1000 由连接器发起，1001 由中转发起，
// 1006 表示没收到关闭帧（异常断开）。这三种是运维实际要区分的。
func closeCodeLabel(code int) string {
	switch code {
	case 1000:
		return "对端关闭 1000"
	case 1001:
		return "中转关闭 1001"
	case 1006:
		return "异常断开 1006"
	case 4002:
		return "连接器协议错误 4002"
	case 4003:
		return "看门狗超时 4003"
	case 4004:
		return "心跳超时 4004"
	default:
		return fmt.Sprintf("关闭码 %d", code)
	}
}

// NoteControlDrop 记录一次可丢控制帧（pong/ping/hostStatus/accountState）因
// 优先队列满而被丢弃。
//
// 类别按"链路 + 帧类型"归：同一条连接的同一种帧只在首次（或 24 小时后）打扰一次，
// 之后只累计。链路标识里带 agentId / deviceId，所以不同 agent 互不掩盖。
// 这是 2026-10-23 回滚事件要补的观察点：当时控制帧丢弃只有一条 closing 日志，
// 无法区分"丢的是 pong"还是"丢的是 deviceAttach"。
func (m *Monitor) NoteControlDrop(drop ControlDrop) {
	if !m.Enabled() {
		return
	}
	defer m.guard("note a control drop")
	m.record("backpressure:control:"+drop.Link+":"+drop.FrameType, recordInput{
		kind:  "backpressure:control",
		title: "控制帧因背压被丢弃",
		summary: fmt.Sprintf("%s 的 %s 控制帧在优先队列满时被丢弃（可丢类别，连接继续）；"+
			"队列 %d 帧 / %d 字节，这条连接共丢 %d 帧，该端已 %.1f 秒没有上行帧",
			drop.Link, drop.FrameType, drop.QueueDepth, drop.QueuedBytes,
			drop.LinkDrops, drop.LastInboundAge.Seconds()),
		details: map[string]any{
			"link": drop.Link, "frame": drop.FrameType, "queueDepth": drop.QueueDepth,
			"queuedBytes": drop.QueuedBytes, "linkControlDrops": drop.LinkDrops,
			"lastInboundAgeMs": drop.LastInboundAge.Milliseconds(),
		},
	})
}

// NoteStreamDrop 记录一条连接的流式帧丢弃满了一个告警窗口（hub 按
// streamDropAlertThreshold 聚合后调它，不是每帧一次）。
//
// 类别按链路归：同一条连接只在首次（或 24 小时后）打扰一次，之后只累计。
// 详情只带链路与窗口计数，不带任何帧内容——流式帧里装的是会话数据。
func (m *Monitor) NoteStreamDrop(drop StreamDrop) {
	if !m.Enabled() {
		return
	}
	defer m.guard("note a stream drop")
	m.record("backpressure:stream:"+drop.Link, recordInput{
		kind:  "backpressure:stream",
		title: "流式帧因持续背压被批量丢弃",
		summary: fmt.Sprintf("%s 的流式帧在队列满时被丢弃，一个窗口内累计 %d 帧（连接继续）；"+
			"队列 %d 帧 / %d 字节（上限 %d），该端已 %.1f 秒没有上行帧，共丢 %d 帧",
			drop.Link, drop.DroppedInWindow, drop.QueueDepth, drop.QueuedBytes,
			drop.ByteLimit, drop.LastInboundAge.Seconds(), drop.TotalDropped),
		details: map[string]any{
			"link": drop.Link, "droppedInWindow": drop.DroppedInWindow,
			"totalDropped": drop.TotalDropped, "queueDepth": drop.QueueDepth,
			"queuedBytes": drop.QueuedBytes, "byteLimit": drop.ByteLimit,
			"lastInboundAgeMs": drop.LastInboundAge.Milliseconds(),
		},
	})
}

// NoteUnpairedSurrogates 记录转发路径刚修好一个落单代理项。这是定位上游根因的取样点。
//
// 详情每次都写落盘日志（那本来就有），但**进告警的样本按天限量**：坏字符可能每分钟
// 来一次，抽样够看形态，不必每条都推给人。
func (m *Monitor) NoteUnpairedSurrogates(event SurrogateEvent) {
	if !m.Enabled() {
		return
	}
	defer m.guard("note a surrogate")
	m.mu.Lock()
	defer m.mu.Unlock()

	damage := event.Damage
	now := m.nowSeconds()
	day := localDay(time.Unix(int64(now), 0))
	taken := m.surrogateSamples[day]
	details := map[string]any{
		"agentId": event.AgentID, "deviceId": event.DeviceID, "frameType": event.FrameType,
	}
	if event.ConnectorVersion != "" {
		details["connectorVersion"] = event.ConnectorVersion
	}
	if event.HostVersion != "" {
		details["hostVersion"] = event.HostVersion
	}
	if event.ClientIP != "" {
		details["clientIp"] = event.ClientIP
	}
	for key, value := range damage.AsDetails() {
		details[key] = value
	}
	if taken < m.surrogateSample {
		m.surrogateSamples[day] = taken + 1
		details["sample"] = fmt.Sprintf("%d/%d", taken+1, m.surrogateSample)
	} else {
		details = map[string]any{
			"agentId": event.AgentID, "deviceId": event.DeviceID,
			"frameType": event.FrameType, "sampled": false,
		}
	}
	m.recordLocked("surrogate:unpaired", recordInput{
		kind:    "corrupt-frame",
		title:   "上游送来了带落单代理项（被切开的 emoji）的帧",
		summary: surrogateSummary(event),
		details: details,
	}, now)
}

// surrogateSummary 把"谁、什么帧、坏在哪"写进一句话。
//
// 帧尾占比是根因线索：接近 0 说明坏字符卡在帧尾，典型是上游按字符切分分片；
// 在帧中间则是字符串拼接本身出了问题。两者的修法不同，所以必须一眼看得到。
func surrogateSummary(event SurrogateEvent) string {
	damage := event.Damage
	source := event.AgentID
	if event.ConnectorVersion != "" || event.HostVersion != "" {
		source += "（连接器 " + defaultText(event.ConnectorVersion, "未知") +
			" / 宿主 " + defaultText(event.HostVersion, "未知") + "）"
	}
	tail := "帧尾还剩 " + strconv.Itoa(damage.TrailingBytes) + " 字节"
	if damage.FrameBytes > 0 {
		tail += fmt.Sprintf("，占 %.1f%%", float64(damage.TrailingBytes)*100/float64(damage.FrameBytes))
	}
	if damage.FrameBytes > 0 && damage.TrailingBytes*10 < damage.FrameBytes {
		tail += "（卡在帧尾，像上游按字符切分分片）"
	}
	return fmt.Sprintf("来自 %s 的 %s 帧，已用 U+FFFD 修好并转发；坏字符位置 %d/%d 字节，%s",
		source, event.FrameType, damage.FirstIndex, damage.FrameBytes, tail)
}

// defaultText 在缺值时回退成一句可读的占位，避免告警里出现空括号。
func defaultText(value, fallback string) string {
	if value == "" {
		return fallback
	}
	return value
}

// ── 判定与落盘 ─────────────────────────────────────────────────────────────

// recordInput 是 record / recordLocked 的共同入参。
type recordInput struct {
	kind    string
	title   string
	summary string
	details map[string]any
	// occurrences 是这次调用代表的发生次数（零值 = 1）。抖动按每次断开累计，
	// 要一次补进多条，不能每调一次只加一。
	occurrences int
	// renotify 覆盖本类别的重报间隔（零值 = 全局 renotifyAfter）。
	renotify time.Duration
}

// record 取到当前时刻后交给 recordLocked。
func (m *Monitor) record(key string, input recordInput) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.recordLocked(key, input, m.nowSeconds())
}

// recordLocked 是去重、限量、入队、落盘的全部逻辑；调用方必须持有 m.mu。
func (m *Monitor) recordLocked(key string, input recordInput, now float64) {
	renotify := m.renotifyAfter
	if input.renotify > 0 {
		renotify = input.renotify
	}
	occurrences := input.occurrences
	if occurrences <= 0 {
		occurrences = 1
	}
	entry, exists := m.seen[key]
	first := !exists
	novel := false
	if !exists {
		entry = categoryState{FirstTS: now, LastTS: now}
		novel = true
	} else {
		novel = now-entry.AlertedTS >= renotify.Seconds()
	}
	entry.Count += occurrences
	entry.LastTS = now
	m.seen[key] = entry
	m.stateDirty = true

	if !novel {
		// 已知类别、还在静默期：只累计。库里那份计数就是"这类还在发生"的证据。
		return
	}
	if !m.allowNowLocked(now) {
		m.suppressed++
		return
	}
	entry.AlertedTS = now
	m.seen[key] = entry
	m.appendLocked(Record{
		TS: int64(now), Key: key, Kind: input.kind, Title: input.title,
		Summary: input.summary, Details: input.details, Count: entry.Count,
		OccurrencesInWindow: entry.Count, SuppressedSinceLastAlert: m.suppressed,
		NewCategory: first,
	})
	m.suppressed = 0
	m.saveStateLocked()
}

// allowNowLocked 是一小时与一天的条数上限；超了只计数，避免告警洪水。
func (m *Monitor) allowNowLocked(now float64) bool {
	for len(m.alertTimes) > 0 && now-m.alertTimes[0] > 86_400 {
		m.alertTimes = m.alertTimes[1:]
	}
	inLastHour := 0
	for _, stamp := range m.alertTimes {
		if now-stamp <= 3600 {
			inLastHour++
		}
	}
	if inLastHour >= m.maxPerHour {
		return false
	}
	if len(m.alertTimes) >= m.maxPerDay {
		return false
	}
	m.alertTimes = append(m.alertTimes, now)
	return true
}

// appendLocked 把一条告警追加进队列；失败只记日志。
func (m *Monitor) appendLocked(record Record) {
	line, err := marshalJSON(record)
	if err != nil {
		m.log.Warn("relay: could not encode an alert record", "error", err)
		return
	}
	path := m.QueuePath()
	if info, err := os.Stat(path); err == nil && info.Size() > MaxQueueBytes {
		m.log.Warn("relay: alert queue is full; dropping one record", "path", path)
		return
	}
	if err := os.MkdirAll(m.alertDir, 0o755); err != nil {
		m.log.Warn("relay: could not create the alert directory", "error", err)
		return
	}
	file, err := os.OpenFile(path, os.O_WRONLY|os.O_CREATE|os.O_APPEND, 0o644)
	if err != nil {
		m.log.Warn("relay: could not open the alert queue", "error", err)
		return
	}
	if _, err := file.Write(append(line, '\n')); err != nil {
		m.log.Warn("relay: could not write the alert queue", "error", err)
		_ = file.Close()
		return
	}
	if err := file.Close(); err != nil {
		m.log.Warn("relay: could not close the alert queue", "error", err)
		return
	}
	m.log.Warn("relay: incident queued", "key", record.Key, "summary", record.Summary)
}

// ── 状态文件（重启后不重复报同一类别）──────────���───────────────────────────

// loadState 读上次的状态；文件缺失、坏掉、版本不认都当没有状态。
func (m *Monitor) loadState() {
	defer m.guard("load the alert state")
	raw, err := os.ReadFile(m.StatePath())
	if err != nil {
		return
	}
	var state stateFile
	if err := json.Unmarshal(raw, &state); err != nil || state.Version != stateVersion {
		return
	}
	for key, entry := range state.Categories {
		if entry.Count < 0 {
			continue
		}
		m.seen[key] = entry
	}
	for day, count := range state.SurrogateSamples {
		value, err := strconv.ParseInt(day, 10, 64)
		if err != nil {
			continue
		}
		m.surrogateSamples[value] = count
	}
}

// saveStateLocked 原子地写状态文件；调用方必须持有 m.mu。
func (m *Monitor) saveStateLocked() {
	if !m.enabled() {
		return
	}
	samples := make(map[string]int, len(m.surrogateSamples))
	for day, count := range m.surrogateSamples {
		samples[strconv.FormatInt(day, 10)] = count
	}
	payload, err := marshalJSON(stateFile{
		Version: stateVersion, SavedAt: int64(m.nowSeconds()),
		Categories: m.seen, SurrogateSamples: samples,
	})
	if err != nil {
		m.log.Debug("relay: could not encode the alert state", "error", err)
		return
	}
	if err := os.MkdirAll(m.alertDir, 0o755); err != nil {
		m.log.Debug("relay: could not create the alert directory", "error", err)
		return
	}
	temporary := m.StatePath() + ".tmp"
	if err := os.WriteFile(temporary, payload, 0o644); err != nil {
		m.log.Debug("relay: could not write the alert state", "error", err)
		return
	}
	if err := os.Rename(temporary, m.StatePath()); err != nil {
		m.log.Debug("relay: could not replace the alert state", "error", err)
		_ = os.Remove(temporary)
		return
	}
	m.stateDirty = false
}

// Flush 周期调用：把计数落盘；没变化就不写。
func (m *Monitor) Flush() {
	if !m.Enabled() {
		return
	}
	defer m.guard("flush the alert state")
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.stateDirty {
		m.saveStateLocked()
	}
}

// SaveState 无条件落盘（关停时用）。
func (m *Monitor) SaveState() {
	if !m.Enabled() {
		return
	}
	defer m.guard("save the alert state")
	m.mu.Lock()
	defer m.mu.Unlock()
	m.saveStateLocked()
}

// guard 把任何意外 panic 变成一条 debug 日志：监控自己不许把调用方带下去。
func (m *Monitor) guard(what string) {
	if recovered := recover(); recovered != nil {
		m.log.Debug("relay: monitor failed to "+what, "panic", recovered)
	}
}

func (m *Monitor) nowSeconds() float64 { return float64(m.clock().UnixNano()) / 1e9 }

func localDay(at time.Time) int64 {
	local := at.In(time.Local)
	return int64(local.Year())*10000 + int64(local.Month())*100 + int64(local.Day())
}

// ── HTTP 中间件 ────────────────────────────────────────────────────────────

// Middleware 把 panic 与 5xx 送进监控，并保持原有的 500 JSON 信封。
//
// 正常请求路径上只多一层 ResponseWriter 包装；异常分支里才有日志与序列化。
// m 为 nil 时只做 panic 兜底（不记录），保证单测与未配置的部署行为不变。
//
// requestId 从 context 读（由 reqctx.Middleware 最外层写入），因此 panic 的日志、
// 告警详情与 500 响应体带的是同一个 ID。
//
// 包装器只实现 Unwrap，不实现 Hijacker：coder/websocket 会顺着 Unwrap 找到真正的
// ResponseWriter，WebSocket 升级因此不受影响。
func Middleware(m *Monitor, logger *slog.Logger) func(http.Handler) http.Handler {
	if logger == nil {
		logger = slog.Default()
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			requestID := reqctx.ID(r.Context())
			recorder := &statusRecorder{ResponseWriter: w, monitor: m,
				request: r, requestID: requestID}
			defer func() {
				recovered := recover()
				if recovered == nil {
					return
				}
				if recovered == http.ErrAbortHandler {
					// net/http 用这个值主动中止响应；不是事故，也不该写 500。
					panic(recovered)
				}
				// 完整栈只在这里取一次：日志要它定位，告警要它的前 2000 字符。
				stackText := string(debug.Stack())
				logger.Error("relay: handler panicked",
					"method", r.Method, "path", r.URL.Path, "requestId", requestID,
					"panic", recovered, "stack", stackText)
				if m.Enabled() {
					// 告警按路由模板归类（README 的承诺：路由只记模板）；本中间件
					// 包在 mux 外层，Pattern 要等分发之后才写进请求，所以在 panic
					// 发生的这一刻惰性取。
					m.NotePanic(recovered, r.Method, reqctx.RouteTemplate(r), requestID,
						captureStack(3), stackText)
				}
				recorder.silent = true
				if !recorder.wroteHeader {
					apierr.WriteWithRequestID(recorder, http.StatusInternalServerError,
						"internal/error", "the relay could not complete this request",
						nil, requestID)
				}
			}()
			next.ServeHTTP(recorder, r)
		})
	}
}

// statusRecorder 观察响应状态码，并把 5xx 报给监控。
type statusRecorder struct {
	http.ResponseWriter
	monitor     *Monitor
	request     *http.Request
	requestID   string
	status      int
	wroteHeader bool
	// silent 为 true 时不把状态码算成事故（panic 已经单独记过）。
	silent bool
}

// SuppressAlert 让本次响应不计成事故；apierr 对协议内预期的 5xx（如电脑离线）
// 在写响应前调用。panic 路径复用同一个标记，避免同一请求记两遍。
func (r *statusRecorder) SuppressAlert() { r.silent = true }

func (r *statusRecorder) WriteHeader(status int) {
	if r.wroteHeader {
		return
	}
	r.wroteHeader = true
	r.status = status
	if !r.silent && status >= 500 && r.monitor.Enabled() {
		// 与 NotePanic 同一口径：告警的 path 是路由模板，不是原始路径
		// （模板在 mux 分发后才就位，所以在写状态码这一刻取）。
		r.monitor.NoteHTTPStatus(r.request.Method, reqctx.RouteTemplate(r.request),
			r.requestID, status)
	}
	r.ResponseWriter.WriteHeader(status)
}

func (r *statusRecorder) Write(payload []byte) (int, error) {
	if !r.wroteHeader {
		r.WriteHeader(http.StatusOK)
	}
	return r.ResponseWriter.Write(payload)
}

// Unwrap 让 http.ResponseController 与 coder/websocket 找到底层 writer。
func (r *statusRecorder) Unwrap() http.ResponseWriter { return r.ResponseWriter }

// ── 小工具 ─────────────────────────────────────────────────────────────────

func defaultSource(source string) string {
	if source == "" {
		return "http"
	}
	return source
}

func maxDuration(left, right time.Duration) time.Duration {
	if right < left {
		return left
	}
	return right
}

func maxInt(left, right int) int {
	if right < left {
		return left
	}
	return right
}

// marshalJSON 与 Python 的 json.dumps(..., ensure_ascii=False,
// separators=(",", ":")) 对齐：不转义 HTML 字符、不追加换行。
func marshalJSON(value any) ([]byte, error) {
	var buffer bytes.Buffer
	encoder := json.NewEncoder(&buffer)
	encoder.SetEscapeHTML(false)
	if err := encoder.Encode(value); err != nil {
		return nil, err
	}
	return bytes.TrimSuffix(buffer.Bytes(), []byte("\n")), nil
}

func truncateRunes(value string, limit int) string {
	if limit <= 0 {
		return ""
	}
	runes := []rune(value)
	if len(runes) <= limit {
		return value
	}
	return string(runes[:limit])
}

// SortedKeys 返回排好序的类别键（诊断/测试用）。
func (m *Monitor) SortedKeys() []string {
	m.mu.Lock()
	defer m.mu.Unlock()
	keys := make([]string, 0, len(m.seen))
	for key := range m.seen {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	return keys
}
