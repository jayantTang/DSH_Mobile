# 兼容细节

## SR-10.01 能力探测与降级

- 能力词表的单一来源是 `docs/relay-contract.json` 的 `capabilities`；连接器的 `SERVER_CAPABILITIES` 与 App 的 `LinkHandshake.Capability` 与之逐字一致，由 `npm run check:contracts` 第 ⑤ 段守住。
- 「缺声明即降级」是单向判定：App 不推测未声明的能力，连接器不假设 App 会发某个方法。
- 降级只影响该能力对应的入口，不整页报错；缺能力不重试、不提示网络失败。
- 典型形态：`_link/*` 保留方法在旧连接器上会被转发到宿主并得到非 JSON 404；该形态说明缺能力，不是网络故障。新连接器对未知 `_link/*` 回 `link/unsupported`，不再转发。
- 新增保留方法的顺序：先加能力位与降级路径，再启用调用；两者同批发布。
- 能力位出现前的过渡版本用版本基线补判：图片变体的能力位是 `image-variants`（0.8.2 起声明），方法本身从 0.8.1 就有，所以 0.8.1 仍走变体路径。基线只写在 `ImageVariantSupport` 一处，版本读不出（空串、`git describe`）时按不支持处理。

## SR-10.02 中转向下兼容

- 协议版本由 `/healthz` 的 `version` 声明；不兼容变更提升该值并与连接器同批发布。
- 旧端冒烟范围：上一版本连接器与上一版本 App 连到新中转，跑连接、收发一条消息、传一个文件、提交一封信。
- 必达帧（`res` 与控制帧）不因背压被判可丢；排不下时按协议断开让客户端重连，不静默丢弃。

## SR-10.03 兼容缺口可验证

- 旧版本行为夹具取自 npm 上已发布的包（例如 `npm pack dsh-plugin-mobile-link@0.6.6`），不手写想象形态。
- 兼容决定在需求条目、变更记录与用例三处对齐；发布记录引用用例路径。

## SR-10.04 宿主升级兼容

- 宿主接口分界：DSH 0.2.2-rc.5 及更早的 `connection` 提供 `authenticatedUrl` 与 `requestRejection`；自 0.2.3-alpha.1 起两者移除，带凭据地址改由 Token 插件在 `webserver/entry-url` 事件中追加，受保护路由改由 `webServer` 按 `auth` 策略准入。
- 适配只按接口是否存在判定：有旧接口走旧接口；否则新宿主路由显式声明 `auth: 'required'` 并由 `webServer` 准入；两者都没有时失败关闭，状态接口给出可读原因。
- 端点解析在宿主内热更重载后仍可继续使用同一进程最近一次提供的带凭据地址；宿主进程重启后旧地址随进程丢弃，等待新事件。
- 新版本连接器必须继续加载在旧宿主上；旧宿主行为不从当前宿主反推，夹具取自上述已发布版本。

## SR-10.05 移动端最低版本提示

- 最低版本以移动端构建号为准：TestFlight 阶段营销版本固定 `1.0`，只有 `CFBundleVersion` 能区分构建；握手字段使用可选最低构建号，不比较营销版本。
- 旧 App 只解码已知字段，新增字段被忽略；因此必须先在 App 发布支持该字段的版本，连接器再逐步提高最低构建号，不能通过断开连接迫使旧 App 升级。
- 连接器面板用已有的设备客户端版本信息先显示低版本提示；手机端提示需要 App 读取握手字段并在连接或会话界面展示 TestFlight 入口。
- 最低构建号读取失败、字段缺失或格式错误时按不提示处理；不要据此把连接判为失败或触发重试循环。

## SR-10.06 宿主目录选择器兼容

- DSH 0.3.0-rc.2 把目录流程占用的归属从 browse 客户端包移到 `dsh-host-directory-picker-auto` 的浏览器半部：browse 客户端只注册 `directory.browser.web` Factory，三个 directory-flow slot 由 auto 客户端占用。连接器为手机目录浏览禁用 auto、直接挂载 browse 后，这三个 slot 在新宿主上无人占用，「添加工作区」入口消失。
- 职责归属：谁固定 browse 后端，谁补齐新宿主的目录流程占用。连接器注册统一入口 `directory.browser`（只转发到 `directory.browser.web`）并占用三个 slot；旧宿主的两处占用仍由 browse 客户端自己注册，不重复占用。
- 新宿主只按 browse 表面是否以 `directory.browser.web` Factory 提供判断（0.2.2-rc.5 也有三个 directory-flow slot，但 browse 客户端仍自己占槽、不注册该 Factory），不读版本号。占用与统一入口挂在连接器客户端的 fiber 上，卸载即撤销。
- 不修改宿主包与 profile；browse 后端与手机 `directoryPicker/list`、`directoryPicker/createDirectory` 的调用不变。
