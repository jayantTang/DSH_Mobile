/**
 * 客户端半边：DSH 界面里的移动端连接入口（spec 010）。界面只用官方原子组件
 * （`@deepseek-ai/dsh-client-ui-primitives`）拼装：遮罩、顶层 Esc、焦点归位归官方 `Modal`，
 * 视觉跟官方 token 走，这里的 CSS 只管版式。小窗自己持有那张配对码（每次打开新签一张）。
 *
 * 形状遵循插件客户端契约（specs/002-.../contracts/client-plugin.md）：
 * CJS 命名空间、只 require 平台 seed 字、顶层除 load 外无副作用、整份脚本套 IIFE。
 * 热更：改本文件不需要重启 DSH，也不用刷新页面（`dsh-client-hmr`，实测约 3 秒生效）。
 */
;(() => {
/** 路由用相对路径：宿主把插件路由挂在同一个源上。 */
const STATUS_ROUTE = 'mobile-link/status'
const ENROLL_ROUTE = 'mobile-link/enroll'
const DEVICES_ROUTE = 'mobile-link/devices'
const REVOKE_ROUTE = 'mobile-link/devices/revoke'
const PAIR_ROUTE = 'mobile-link/pair-code'
const REGENERATE_ROUTE = 'mobile-link/pair-code/regenerate'
const SLOT_ENTRY = 'sidebar.footer.action'
const SLOT_OVERLAY = 'shell.overlay'
const ENTRY_ID = 'mobile-link-entry'
const PANEL_ID = 'mobile-link-panel'
const STYLE_ID = 'dsh-mobile-link-style'
const PACKAGE_NAME = 'dsh-plugin-mobile-link'
const UPDATE_STORAGE_KEY = 'dsh-mobile-link.update.v1'
/**
 * UI language: Chinese is the source language; English and Spanish come from the tables
 * below, picked from `navigator.language`, and an untranslated sentence falls back to the
 * source text. Inlined here because the client half is a hand-written bundle that only
 * requires platform seeds.
 */
const MESSAGES = {
  en: {
    '手机 App 需更新到 ${version}': 'Phone app must update to ${version}',
    '检查': 'Check',
    '移除旧版本': 'Remove old version',
    '安装新版本': 'Install new version',
    '恢复旧版本': 'Restore old version',
    '当前为 Git 安装，请在插件页更新。': 'This is a Git install; update it from the Plugins page.',
    '当前为本地链接安装，不能通过面板更新。': 'This is a local link install and cannot be updated from the panel.',
    '当前为本地文件安装，不能通过面板更新。': 'This is a local file install and cannot be updated from the panel.',
    '当前安装方式不支持面板内更新。': 'This installation cannot be updated from the panel.',
    '无法检查更新：${message}': 'Could not check for updates: ${message}',
    '找不到连接器插件记录。': 'Connector plugin record not found.',
    '更新失败：${message}': 'Update failed: ${message}',
    '更新已完成：${version}': 'Updated to ${version}',
    '需要重启 DSH 才能生效。': 'Restart DSH for this change to take effect.',
    '更新未完成，当前仍为 ${version}。': 'Update did not complete; still on ${version}.',
    '无法确认更新结果，请再次检查。': 'Could not confirm the update result; check again.',
    '版本更新': 'Version update',
    '当前版本：${version}': 'Current version: ${version}',
    '正在检查更新…': 'Checking for updates…',
    '发现新版本 ${version}': 'New version available: ${version}',
    '更新到 ${version}': 'Update to ${version}',
    '已是最新版本': 'You are on the latest version',
    '正在更新…': 'Updating…',
    '更新中：${step}': 'Updating: ${step}',
    '检查更新': 'Check for updates',
    '（已配对 ${paired}/${max}）': '(paired ${paired}/${max})',
    '移动端连接': 'Mobile link',
    '移动端连接：二维码、已配对的手机与连接状态': 'Mobile link: QR code, paired phones and link status',
    '此电脑尚未登记': 'This computer is not registered',
    '此电脑尚未登记。请使用命令行完成登记：': 'This computer is not registered. Register it from the command line:',
    '登记此电脑以连接中转服务器。': 'Register this computer to connect to the relay.',
    '此电脑已登记。': 'This computer is registered.',
    '中转地址': 'Relay address',
    '中转服务器': 'Relay',
    '已预填，可修改。': 'Pre-filled; editable.',
    '由配置指定，不可修改。': 'Set by the configuration; not editable.',
    '请输入中转地址。': 'Enter the relay address.',
    '中转地址无效。': 'The relay address is not valid.',
    '请输入有效的中转地址。': 'Enter a valid relay address.',
    '尝试次数过多，请稍后重试。': 'Too many attempts; try again later.',
    '中转服务器未响应，请稍后重试。': 'The relay did not respond; try again later.',
    '中转服务器登记失败，请稍后重试。': 'The relay refused the registration; try again later.',
    '中转服务器返回了无法识别的响应。': 'The relay returned an unknown response.',
    '连接器正在停止，请稍后重试。': 'The connector is stopping; try again later.',
    '连接器内部错误，请稍后重试。': 'Internal connector error; try again later.',
    '登记信息未能保存到此电脑，请检查磁盘权限。': 'The registration could not be saved; check the disk permissions.',
    '登记后将自动连接。': 'It connects automatically once registered.',
    '登记失败，请重试。': 'Registration failed; try again.',
    '正在登记…': 'Registering…',
    '正在获取…': 'Fetching…',
    '正在读取状态…': 'Reading status…',
    '正在连接…': 'Connecting…',
    '登记': 'Register',
    '重试': 'Retry',
    '无法读取连接状态。': 'Could not read the link status.',
    '无法连接中转服务器，请检查地址与网络。': 'Could not reach the relay; check the address and the network.',
    '状态未知': 'Unknown state',
    '已连接': 'Connected',
    '在线': 'online',
    '离线': 'offline',
    '未连接，正在重新连接': 'Not connected, reconnecting',
    '连接器已停用': 'Connector disabled',
    '连接器已停用。': 'Connector disabled.',
    '连接器已停用。请在插件配置中启用后重试。': 'Connector disabled. Enable it in the plugin configuration and retry.',
    '配对二维码': 'Pairing QR code',
    '获取配对码': 'Get pairing code',
    '暂无配对码。': 'No pairing code yet.',
    '复制配对码': 'Copy pairing code',
    '已复制': 'Copied',
    '重新生成': 'Regenerate',
    '长期有效直到重新生成': 'Valid until regenerated',
    '已配对设备': 'Paired devices',
    '暂无已配对设备': 'No paired devices',
    '暂无已配对设备。': 'No paired devices.',
    '无法读取全部已配对设备。': 'Could not read the full device list.',
    '撤销中…': 'Revoking…',
    '撤销失败，请稍后重试。': 'Revocation failed; try again later.',
    '撤销设备': 'Revoke device',
    '撤销这台设备': 'Revoke this device',
    '撤销这台设备？': 'Revoke this device?',
    '这台设备不属于此电脑。': 'This device does not belong to this computer.',
    '设备不存在或已被撤销。': 'The device does not exist or was already revoked.',
    '撤销': 'Revoke',
    '这台设备': 'this device',
    '设备': 'Device',
    '未命名设备': 'Unnamed device',
    '关闭': 'Close',
    '取消': 'Cancel',
    '完成': 'Done',
    '尚未安装 iOS App？': 'No iOS app yet?',
    '安装 DSHM': 'Install DSHM',
    '查看安装方式': 'See how to install',
    '打开 DSHM，扫描电脑上的配对二维码。': 'Open DSHM and scan the QR code on this computer.',
    '在 iPhone 或 iPad 上通过 TestFlight 安装。': 'Install it on iPhone or iPad with TestFlight.',
    '从 App Store 安装 TestFlight。': 'Install TestFlight from the App Store.',
    '打开 TestFlight 邀请链接，安装 DSHM。': 'Open the TestFlight invite link and install DSHM.',
    '需要 iOS 17、iPadOS 17 或更高版本。': 'Requires iOS 17, iPadOS 17 or later.',
    '命令行登记（适用于无界面环境）': 'Command-line registration (headless)',
    '上次错误': 'Last error',
    'dsh-mobile-link enroll --relay <中转地址>': 'dsh-mobile-link enroll --relay <relay-address>',
    'wss://<中转地址>/dsh-link': 'wss://<relay>/dsh-link',
    'GitHub 仓库': 'GitHub repository',
    '欢迎在 GitHub 上为项目加星标。': 'If it helps you, star the project on GitHub.',
    '官方原子组件不可用，移动端连接入口未注册': 'Official primitives unavailable; the entry was not registered',
    '连不上本机连接器：${error}': 'Cannot reach the local connector: ${error}',
    '面板状态层没起来：${error}': 'The status layer did not come up: ${error}',
    '小窗没注册上：${error}': 'The panel was not registered: ${error}',
    '侧栏入口没注册上：${error}': 'The sidebar entry was not registered: ${error}',
    '连接器应答 HTTP ${status}': 'The connector answered HTTP ${status}',
    '连接器应答无法解析（HTTP ${status}）': 'Unreadable connector response (HTTP ${status})',
    '“${name}”将无法继续连接。需要重新扫码才能再次配对。': '“${name}” will no longer connect. Scan the code again to pair it.',
    '${online} 台在线': '${online} online',
    '${total} 台在线': '${total} online',
    '${online} 台在线，共 ${total} 台': '${online} of ${total} online',
    '${online} 台在线，共 ${total} 台已配对': '${online} of ${total} paired online',
    '有效期至 ${hasta}（剩余 ${resto}）': 'Valid until ${hasta} (${resto} left)',
  },
  es: {
    '手机 App 需更新到 ${version}': 'La app del teléfono debe actualizarse a ${version}',
    '检查': 'Comprobar',
    '移除旧版本': 'Quitar versión anterior',
    '安装新版本': 'Instalar versión nueva',
    '恢复旧版本': 'Restaurar versión anterior',
    '当前为 Git 安装，请在插件页更新。': 'Esta instalación es de Git; actualízala desde la página de plugins.',
    '当前为本地链接安装，不能通过面板更新。': 'Esta instalación es un enlace local y no se puede actualizar desde el panel.',
    '当前为本地文件安装，不能通过面板更新。': 'Esta instalación es un archivo local y no se puede actualizar desde el panel.',
    '当前安装方式不支持面板内更新。': 'Esta instalación no se puede actualizar desde el panel.',
    '无法检查更新：${message}': 'No se pudieron comprobar las actualizaciones: ${message}',
    '找不到连接器插件记录。': 'No se encontró el registro del complemento de conexión.',
    '更新失败：${message}': 'Error de actualización: ${message}',
    '更新已完成：${version}': 'Actualizado a ${version}',
    '需要重启 DSH 才能生效。': 'Reinicia DSH para aplicar este cambio.',
    '更新未完成，当前仍为 ${version}。': 'La actualización no se completó; sigues en ${version}.',
    '无法确认更新结果，请再次检查。': 'No se pudo confirmar el resultado; vuelve a comprobar.',
    '版本更新': 'Actualización de versión',
    '当前版本：${version}': 'Versión actual: ${version}',
    '正在检查更新…': 'Comprobando actualizaciones…',
    '发现新版本 ${version}': 'Nueva versión disponible: ${version}',
    '更新到 ${version}': 'Actualizar a ${version}',
    '已是最新版本': 'Ya tienes la última versión',
    '正在更新…': 'Actualizando…',
    '更新中：${step}': 'Actualizando: ${step}',
    '检查更新': 'Comprobar actualizaciones',
    '（已配对 ${paired}/${max}）': '(emparejados ${paired}/${max})',
    '移动端连接': 'Conexión móvil',
    '移动端连接：二维码、已配对的手机与连接状态': 'Conexión móvil: código QR, teléfonos emparejados y estado',
    '此电脑尚未登记': 'Este equipo no está registrado',
    '此电脑尚未登记。请使用命令行完成登记：': 'Este equipo no está registrado. Regístralo desde la línea de comandos:',
    '登记此电脑以连接中转服务器。': 'Registra este equipo para conectarlo al relay.',
    '此电脑已登记。': 'Este equipo ya está registrado.',
    '中转地址': 'Dirección del relay',
    '中转服务器': 'Relay',
    '已预填，可修改。': 'Viene rellenada; se puede editar.',
    '由配置指定，不可修改。': 'Fijada por la configuración; no se puede editar.',
    '请输入中转地址。': 'Introduce la dirección del relay.',
    '中转地址无效。': 'La dirección del relay no es válida.',
    '请输入有效的中转地址。': 'Introduce una dirección de relay válida.',
    '尝试次数过多，请稍后重试。': 'Demasiados intentos; vuelve a intentarlo más tarde.',
    '中转服务器未响应，请稍后重试。': 'El relay no respondió; vuelve a intentarlo más tarde.',
    '中转服务器登记失败，请稍后重试。': 'El relay rechazó el registro; vuelve a intentarlo más tarde.',
    '中转服务器返回了无法识别的响应。': 'El relay devolvió una respuesta desconocida.',
    '连接器正在停止，请稍后重试。': 'El conector se está deteniendo; vuelve a intentarlo más tarde.',
    '连接器内部错误，请稍后重试。': 'Error interno del conector; vuelve a intentarlo más tarde.',
    '登记信息未能保存到此电脑，请检查磁盘权限。': 'No se pudo guardar el registro; revisa los permisos del disco.',
    '登记后将自动连接。': 'Se conecta solo al registrarlo.',
    '登记失败，请重试。': 'Falló el registro; vuelve a intentarlo.',
    '正在登记…': 'Registrando…',
    '正在获取…': 'Obteniendo…',
    '正在读取状态…': 'Leyendo el estado…',
    '正在连接…': 'Conectando…',
    '登记': 'Registrar',
    '重试': 'Reintentar',
    '无法读取连接状态。': 'No se pudo leer el estado de la conexión.',
    '无法连接中转服务器，请检查地址与网络。': 'No se pudo conectar al relay; revisa la dirección y la red.',
    '状态未知': 'Estado desconocido',
    '已连接': 'Conectado',
    '在线': 'en línea',
    '离线': 'sin conexión',
    '未连接，正在重新连接': 'Sin conexión, reconectando',
    '连接器已停用': 'Conector desactivado',
    '连接器已停用。': 'Conector desactivado.',
    '连接器已停用。请在插件配置中启用后重试。': 'Conector desactivado. Actívalo en la configuración del plugin y reintenta.',
    '配对二维码': 'Código QR de emparejamiento',
    '获取配对码': 'Obtener código de emparejamiento',
    '暂无配对码。': 'Todavía no hay código de emparejamiento.',
    '复制配对码': 'Copiar código de emparejamiento',
    '已复制': 'Copiado',
    '重新生成': 'Regenerar',
    '长期有效直到重新生成': 'Válido hasta que se regenere',
    '已配对设备': 'Dispositivos emparejados',
    '暂无已配对设备': 'Sin dispositivos emparejados',
    '暂无已配对设备。': 'Sin dispositivos emparejados.',
    '无法读取全部已配对设备。': 'No se pudo leer la lista completa de dispositivos.',
    '撤销中…': 'Revocando…',
    '撤销失败，请稍后重试。': 'Falló la revocación; vuelve a intentarlo más tarde.',
    '撤销设备': 'Revocar dispositivo',
    '撤销这台设备': 'Revocar este dispositivo',
    '撤销这台设备？': '¿Revocar este dispositivo?',
    '这台设备不属于此电脑。': 'Este dispositivo no pertenece a este equipo.',
    '设备不存在或已被撤销。': 'El dispositivo no existe o ya fue revocado.',
    '撤销': 'Revocar',
    '这台设备': 'este dispositivo',
    '设备': 'Dispositivo',
    '未命名设备': 'Dispositivo sin nombre',
    '关闭': 'Cerrar',
    '取消': 'Cancelar',
    '完成': 'Listo',
    '尚未安装 iOS App？': '¿Todavía no tienes la app de iOS?',
    '安装 DSHM': 'Instalar DSHM',
    '查看安装方式': 'Ver cómo instalar',
    '打开 DSHM，扫描电脑上的配对二维码。': 'Abre DSHM y escanea el código QR de este equipo.',
    '在 iPhone 或 iPad 上通过 TestFlight 安装。': 'Instálala en iPhone o iPad con TestFlight.',
    '从 App Store 安装 TestFlight。': 'Instala TestFlight desde el App Store.',
    '打开 TestFlight 邀请链接，安装 DSHM。': 'Abre el enlace de invitación de TestFlight e instala DSHM.',
    '需要 iOS 17、iPadOS 17 或更高版本。': 'Requiere iOS 17, iPadOS 17 o superior.',
    '命令行登记（适用于无界面环境）': 'Registro por línea de comandos (sin interfaz)',
    '上次错误': 'Último error',
    'dsh-mobile-link enroll --relay <中转地址>': 'dsh-mobile-link enroll --relay <direccion-del-relay>',
    'wss://<中转地址>/dsh-link': 'wss://<relay>/dsh-link',
    'GitHub 仓库': 'Repositorio en GitHub',
    '欢迎在 GitHub 上为项目加星标。': 'Si te sirve, deja una estrella en GitHub.',
    '官方原子组件不可用，移动端连接入口未注册': 'Los componentes oficiales no están disponibles; la entrada no se registró',
    '连不上本机连接器：${error}': 'No se pudo conectar al conector local: ${error}',
    '面板状态层没起来：${error}': 'No se pudo iniciar la capa de estado: ${error}',
    '小窗没注册上：${error}': 'No se pudo registrar la ventana: ${error}',
    '侧栏入口没注册上：${error}': 'No se pudo registrar la entrada de la barra lateral: ${error}',
    '连接器应答 HTTP ${status}': 'El conector respondió HTTP ${status}',
    '连接器应答无法解析（HTTP ${status}）': 'Respuesta del conector ilegible (HTTP ${status})',
    '“${name}”将无法继续连接。需要重新扫码才能再次配对。': '“${name}” dejará de conectarse. Habrá que escanear el código otra vez.',
    '${online} 台在线': '${online} en línea',
    '${total} 台在线': '${total} en línea',
    '${online} 台在线，共 ${total} 台': '${online} de ${total} en línea',
    '${online} 台在线，共 ${total} 台已配对': '${online} de ${total} emparejados en línea',
    '有效期至 ${hasta}（剩余 ${resto}）': 'Válido hasta ${hasta} (quedan ${resto})',
  },
  ja: {
    '手机 App 需更新到 ${version}': 'スマートフォンのアプリを ${version} 以上に更新してください',
    '检查': '確認',
    '移除旧版本': '旧バージョンを削除',
    '安装新版本': '新バージョンをインストール',
    '恢复旧版本': '旧バージョンを復元',
    '当前为 Git 安装，请在插件页更新。': 'Git インストールです。プラグインページから更新してください。',
    '当前为本地链接安装，不能通过面板更新。': 'ローカルリンクのインストールです。パネルからは更新できません。',
    '当前为本地文件安装，不能通过面板更新。': 'ローカルファイルのインストールです。パネルからは更新できません。',
    '当前安装方式不支持面板内更新。': 'このインストール方法はパネルからの更新に対応していません。',
    '无法检查更新：${message}': '更新を確認できません：${message}',
    '找不到连接器插件记录。': 'コネクタープラグインの記録が見つかりません。',
    '更新失败：${message}': '更新に失敗しました：${message}',
    '更新已完成：${version}': '${version} に更新しました',
    '需要重启 DSH 才能生效。': '反映するには DSH を再起動してください。',
    '更新未完成，当前仍为 ${version}。': '更新は完了しませんでした。現在は ${version} のままです。',
    '无法确认更新结果，请再次检查。': '更新結果を確認できません。再度確認してください。',
    '版本更新': 'バージョン更新',
    '当前版本：${version}': '現在のバージョン：${version}',
    '正在检查更新…': '更新を確認しています…',
    '发现新版本 ${version}': '新しいバージョンがあります：${version}',
    '更新到 ${version}': '${version} に更新',
    '已是最新版本': 'すでに最新版本です',
    '正在更新…': '更新しています…',
    '更新中：${step}': '更新中：${step}',
    '检查更新': '更新を確認',
    '（已配对 ${paired}/${max}）': '（ペアリング済み ${paired}/${max}）',
    '移动端连接': 'モバイルリンク',
    '移动端连接：二维码、已配对的手机与连接状态': 'モバイルリンク：QRコード、ペアリング済みスマートフォン、リンク状態',
    '此电脑尚未登记': 'このコンピューターは登録されていません',
    '此电脑尚未登记。请使用命令行完成登记：': 'このコンピューターは登録されていません。コマンドラインから登録してください：',
    '登记此电脑以连接中转服务器。': 'リレーに接続するには、このコンピューターを登録してください。',
    '此电脑已登记。': 'このコンピューターは登録されています。',
    '中转地址': 'リレーアドレス',
    '中转服务器': 'リレー',
    '已预填，可修改。': '事前入力済み。編集可能です。',
    '由配置指定，不可修改。': '設定により指定されています。編集できません。',
    '请输入中转地址。': 'リレーアドレスを入力してください。',
    '中转地址无效。': 'リレーアドレスが無効です。',
    '请输入有效的中转地址。': '有効なリレーアドレスを入力してください。',
    '尝试次数过多，请稍后重试。': '試行回数が多すぎます。後でもう一度お試しください。',
    '中转服务器未响应，请稍后重试。': 'リレーが応答しませんでした。後でもう一度お試しください。',
    '中转服务器登记失败，请稍后重试。': 'リレーが登録を拒否しました。後でもう一度お試しください。',
    '中转服务器返回了无法识别的响应。': 'リレーから不明な応答が返されました。',
    '连接器正在停止，请稍后重试。': 'コネクターは停止中です。後でもう一度お試しください。',
    '连接器内部错误，请稍后重试。': 'コネクターの内部エラーです。後でもう一度お試しください。',
    '登记信息未能保存到此电脑，请检查磁盘权限。': '登録を保存できませんでした。ディスクの権限を確認してください。',
    '登记后将自动连接。': '登録すると自動的に接続されます。',
    '登记失败，请重试。': '登録に失敗しました。もう一度お試しください。',
    '正在登记…': '登録中…',
    '正在获取…': '取得中…',
    '正在读取状态…': '状態を読み取り中…',
    '正在连接…': '接続中…',
    '登记': '登録',
    '重试': '再試行',
    '无法读取连接状态。': 'リンク状態を読み取れませんでした。',
    '无法连接中转服务器，请检查地址与网络。': 'リレーに到達できませんでした。アドレスとネットワークを確認してください。',
    '状态未知': '不明な状態',
    '已连接': '接続済み',
    '在线': 'オンライン',
    '离线': 'オフライン',
    '未连接，正在重新连接': '未接続、再接続中',
    '连接器已停用': 'コネクターが無効です',
    '连接器已停用。': 'コネクターが無効です。',
    '连接器已停用。请在插件配置中启用后重试。': 'コネクターが無効です。プラグイン設定で有効にして再試行してください。',
    '配对二维码': 'ペアリング用QRコード',
    '获取配对码': 'ペアリングコードを取得',
    '暂无配对码。': 'ペアリングコードはまだありません。',
    '复制配对码': 'ペアリングコードをコピー',
    '已复制': 'コピーしました',
    '重新生成': '再生成',
    '长期有效直到重新生成': '再生成するまで有効',
    '已配对设备': 'ペアリング済みデバイス',
    '暂无已配对设备': 'ペアリング済みデバイスなし',
    '暂无已配对设备。': 'ペアリング済みデバイスはありません。',
    '无法读取全部已配对设备。': 'デバイスリスト全体を読み取れませんでした。',
    '撤销中…': '取り消し中…',
    '撤销失败，请稍后重试。': '取り消しに失敗しました。後でもう一度お試しください。',
    '撤销设备': 'デバイスを取り消す',
    '撤销这台设备': 'このデバイスを取り消す',
    '撤销这台设备？': 'このデバイスを取り消しますか？',
    '这台设备不属于此电脑。': 'このデバイスはこのコンピューターに属していません。',
    '设备不存在或已被撤销。': 'デバイスが存在しないか、すでに取り消されています。',
    '撤销': '取り消す',
    '这台设备': 'このデバイス',
    '设备': 'デバイス',
    '未命名设备': '名前のないデバイス',
    '关闭': '閉じる',
    '取消': 'キャンセル',
    '完成': '完了',
    '尚未安装 iOS App？': 'iOSアプリをまだお持ちでないですか？',
    '安装 DSHM': 'DSHMをインストール',
    '查看安装方式': 'インストール方法を見る',
    '打开 DSHM，扫描电脑上的配对二维码。': 'DSHMを開き、このコンピューターのQRコードをスキャンしてください。',
    '在 iPhone 或 iPad 上通过 TestFlight 安装。': 'TestFlightを使用してiPhoneまたはiPadにインストールします。',
    '从 App Store 安装 TestFlight。': 'App StoreからTestFlightをインストールしてください。',
    '打开 TestFlight 邀请链接，安装 DSHM。': 'TestFlightの招待リンクを開き、DSHMをインストールしてください。',
    '需要 iOS 17、iPadOS 17 或更高版本。': 'iOS 17、iPadOS 17以降が必要です。',
    '命令行登记（适用于无界面环境）': 'コマンドライン登録（ヘッドレス）',
    '上次错误': '最後のエラー',
    'dsh-mobile-link enroll --relay <中转地址>': 'dsh-mobile-link enroll --relay <relay-address>',
    'wss://<中转地址>/dsh-link': 'wss://<relay>/dsh-link',
    'GitHub 仓库': 'GitHubリポジトリ',
    '欢迎在 GitHub 上为项目加星标。': 'お役に立てたら、GitHubでプロジェクトにスターを付けてください。',
    '官方原子组件不可用，移动端连接入口未注册': '公式プリミティブが利用できないため、エントリは登録されませんでした',
    '连不上本机连接器：${error}': 'ローカルコネクターに到達できません：${error}',
    '面板状态层没起来：${error}': 'ステータスレイヤーが起動しませんでした：${error}',
    '小窗没注册上：${error}': 'パネルは登録されませんでした：${error}',
    '侧栏入口没注册上：${error}': 'サイドバーエントリは登録されませんでした：${error}',
    '连接器应答 HTTP ${status}': 'コネクターがHTTP ${status}を返しました',
    '连接器应答无法解析（HTTP ${status}）': 'コネクターの応答を読み取れません（HTTP ${status}）',
    '“${name}”将无法继续连接。需要重新扫码才能再次配对。': '「${name}」は今後接続できなくなります。ペアリングし直すには、もう一度コードをスキャンしてください。',
    '${online} 台在线': '${online} オンライン',
    '${total} 台在线': '${total} オンライン',
    '${online} 台在线，共 ${total} 台': '${total} 台中 ${online} がオンライン',
    '${online} 台在线，共 ${total} 台已配对': 'ペアリング済み ${total} 台中 ${online} がオンライン',
    '有效期至 ${hasta}（剩余 ${resto}）': '${hasta} まで有効（残り ${resto}）',
  },
  'zh-Hant': {
    '手机 App 需更新到 ${version}': '手機 App 需更新至 ${version}',
    '检查': '檢查',
    '移除旧版本': '移除舊版本',
    '安装新版本': '安裝新版本',
    '恢复旧版本': '還原舊版本',
    '当前为 Git 安装，请在插件页更新。': '目前為 Git 安裝，請在插件頁更新。',
    '当前为本地链接安装，不能通过面板更新。': '目前為本機連結安裝，無法從面板更新。',
    '当前为本地文件安装，不能通过面板更新。': '目前為本機檔案安裝，無法從面板更新。',
    '当前安装方式不支持面板内更新。': '目前安裝方式不支援面板內更新。',
    '无法检查更新：${message}': '無法檢查更新：${message}',
    '找不到连接器插件记录。': '找不到連接器外掛記錄。',
    '更新失败：${message}': '更新失敗：${message}',
    '更新已完成：${version}': '已更新至 ${version}',
    '需要重启 DSH 才能生效。': '需要重新啟動 DSH 才能生效。',
    '更新未完成，当前仍为 ${version}。': '更新未完成，目前仍為 ${version}。',
    '无法确认更新结果，请再次检查。': '無法確認更新結果，請再次檢查。',
    '版本更新': '版本更新',
    '当前版本：${version}': '目前版本：${version}',
    '正在检查更新…': '正在檢查更新…',
    '发现新版本 ${version}': '發現新版本 ${version}',
    '更新到 ${version}': '更新至 ${version}',
    '已是最新版本': '已是最新版本',
    '正在更新…': '正在更新…',
    '更新中：${step}': '更新中：${step}',
    '检查更新': '檢查更新',
    '（已配对 ${paired}/${max}）': '（已配對 ${paired}/${max}）',
    '移动端连接': '手機連結',
    '移动端连接：二维码、已配对的手机与连接状态': '手機連結：QR 碼、已配對手機和連結狀態',
    '此电脑尚未登记': '這台電腦尚未註冊',
    '此电脑尚未登记。请使用命令行完成登记：': '這台電腦尚未註冊。請從指令列註冊：',
    '登记此电脑以连接中转服务器。': '註冊這台電腦以連線至中繼站。',
    '此电脑已登记。': '這台電腦已註冊。',
    '中转地址': '中繼站位址',
    '中转服务器': '中繼站',
    '已预填，可修改。': '已預填；可編輯。',
    '由配置指定，不可修改。': '由設定檔設定；不可編輯。',
    '请输入中转地址。': '輸入中繼站位址。',
    '中转地址无效。': '中繼站位址無效。',
    '请输入有效的中转地址。': '輸入有效的中繼站位址。',
    '尝试次数过多，请稍后重试。': '嘗試次數過多；請稍後再試。',
    '中转服务器未响应，请稍后重试。': '中繼站無回應；請稍後再試。',
    '中转服务器登记失败，请稍后重试。': '中繼站拒絕註冊；請稍後再試。',
    '中转服务器返回了无法识别的响应。': '中繼站回傳未知回應。',
    '连接器正在停止，请稍后重试。': '連接器正在停止；請稍後再試。',
    '连接器内部错误，请稍后重试。': '連接器內部錯誤；請稍後再試。',
    '登记信息未能保存到此电脑，请检查磁盘权限。': '無法儲存註冊；請檢查磁碟權限。',
    '登记后将自动连接。': '註冊後會自動連線。',
    '登记失败，请重试。': '註冊失敗；請重試。',
    '正在登记…': '註冊中…',
    '正在获取…': '擷取中…',
    '正在读取状态…': '讀取狀態中…',
    '正在连接…': '連線中…',
    '登记': '註冊',
    '重试': '重試',
    '无法读取连接状态。': '無法讀取連結狀態。',
    '无法连接中转服务器，请检查地址与网络。': '無法連上中繼站；請檢查位址和網路。',
    '状态未知': '未知狀態',
    '已连接': '已連線',
    '在线': '線上',
    '离线': '離線',
    '未连接，正在重新连接': '未連線，重新連線中',
    '连接器已停用': '連接器已停用',
    '连接器已停用。': '連接器已停用。',
    '连接器已停用。请在插件配置中启用后重试。': '連接器已停用。請在外掛程式設定中啟用並重試。',
    '配对二维码': '配對 QR 碼',
    '获取配对码': '取得配對碼',
    '暂无配对码。': '尚無配對碼。',
    '复制配对码': '複製配對碼',
    '已复制': '已複製',
    '重新生成': '重新產生',
    '长期有效直到重新生成': '在重新產生前有效',
    '已配对设备': '已配對裝置',
    '暂无已配对设备': '沒有已配對裝置',
    '暂无已配对设备。': '沒有已配對裝置。',
    '无法读取全部已配对设备。': '無法讀取完整裝置清單。',
    '撤销中…': '撤銷中…',
    '撤销失败，请稍后重试。': '撤銷失敗；請稍後再試。',
    '撤销设备': '撤銷裝置',
    '撤销这台设备': '撤銷此裝置',
    '撤销这台设备？': '要撤銷此裝置嗎？',
    '这台设备不属于此电脑。': '此裝置不屬於這台電腦。',
    '设备不存在或已被撤销。': '此裝置不存在或已撤銷。',
    '撤销': '撤銷',
    '这台设备': '此裝置',
    '设备': '裝置',
    '未命名设备': '未命名裝置',
    '关闭': '關閉',
    '取消': '取消',
    '完成': '完成',
    '尚未安装 iOS App？': '還沒有 iOS App 嗎？',
    '安装 DSHM': '安裝 DSHM',
    '查看安装方式': '查看安裝方式',
    '打开 DSHM，扫描电脑上的配对二维码。': '開啟 DSHM 並掃描這台電腦上的 QR 碼。',
    '在 iPhone 或 iPad 上通过 TestFlight 安装。': '使用 TestFlight 在 iPhone 或 iPad 上安裝。',
    '从 App Store 安装 TestFlight。': '從 App Store 安裝 TestFlight。',
    '打开 TestFlight 邀请链接，安装 DSHM。': '開啟 TestFlight 邀請連結並安裝 DSHM。',
    '需要 iOS 17、iPadOS 17 或更高版本。': '需要 iOS 17、iPadOS 17 或以上版本。',
    '命令行登记（适用于无界面环境）': '指令列註冊（無頭模式）',
    '上次错误': '最後錯誤',
    'dsh-mobile-link enroll --relay <中转地址>': 'dsh-mobile-link enroll --relay <relay-address>',
    'wss://<中转地址>/dsh-link': 'wss://<relay>/dsh-link',
    'GitHub 仓库': 'GitHub 儲存庫',
    '欢迎在 GitHub 上为项目加星标。': '如果有幫助，請在 GitHub 上為專案按星號。',
    '官方原子组件不可用，移动端连接入口未注册': '官方基本功能不可用；條目未註冊',
    '连不上本机连接器：${error}': '無法連線至本機連接器：${error}',
    '面板状态层没起来：${error}': '狀態層未能啟動：${error}',
    '小窗没注册上：${error}': '面板未註冊：${error}',
    '侧栏入口没注册上：${error}': '側邊欄條目未註冊：${error}',
    '连接器应答 HTTP ${status}': '連接器回應 HTTP ${status}',
    '连接器应答无法解析（HTTP ${status}）': '無法讀取的連接器回應（HTTP ${status}）',
    '“${name}”将无法继续连接。需要重新扫码才能再次配对。': '「${name}」將不再連線。請再次掃描代碼以進行配對。',
    '${online} 台在线': '${online} 線上',
    '${total} 台在线': '${total} 線上',
    '${online} 台在线，共 ${total} 台': '${online} / ${total} 線上',
    '${online} 台在线，共 ${total} 台已配对': '${online} / ${total} 已配對線上',
    '有效期至 ${hasta}（剩余 ${resto}）': '有效至 ${hasta}（剩餘 ${resto}）',
  },
  ko: {
    '手机 App 需更新到 ${version}': '휴대폰 앱을 ${version} 이상으로 업데이트해야 합니다',
    '检查': '확인',
    '移除旧版本': '이전 버전 제거',
    '安装新版本': '새 버전 설치',
    '恢复旧版本': '이전 버전 복원',
    '当前为 Git 安装，请在插件页更新。': 'Git 설치입니다. 플러그인 페이지에서 업데이트하세요.',
    '当前为本地链接安装，不能通过面板更新。': '로컬 링크 설치입니다. 패널에서 업데이트할 수 없습니다.',
    '当前为本地文件安装，不能通过面板更新。': '로컬 파일 설치입니다. 패널에서 업데이트할 수 없습니다.',
    '当前安装方式不支持面板内更新。': '이 설치 방식은 패널 업데이트를 지원하지 않습니다.',
    '无法检查更新：${message}': '업데이트를 확인할 수 없습니다: ${message}',
    '找不到连接器插件记录。': '커넥터 플러그인 기록을 찾을 수 없습니다.',
    '更新失败：${message}': '업데이트 실패: ${message}',
    '更新已完成：${version}': '${version}(으)로 업데이트됨',
    '需要重启 DSH 才能生效。': '적용하려면 DSH를 재시작해야 합니다.',
    '更新未完成，当前仍为 ${version}。': '업데이트가 완료되지 않았습니다. 현재 ${version}입니다.',
    '无法确认更新结果，请再次检查。': '업데이트 결과를 확인할 수 없습니다. 다시 확인하세요.',
    '版本更新': '버전 업데이트',
    '当前版本：${version}': '현재 버전: ${version}',
    '正在检查更新…': '업데이트 확인 중…',
    '发现新版本 ${version}': '새 버전 사용 가능: ${version}',
    '更新到 ${version}': '${version}(으)로 업데이트',
    '已是最新版本': '최신 버전입니다',
    '正在更新…': '업데이트 중…',
    '更新中：${step}': '업데이트 중: ${step}',
    '检查更新': '업데이트 확인',
    '（已配对 ${paired}/${max}）': '(페어링됨 ${paired}/${max})',
    '移动端连接': '모바일 링크',
    '移动端连接：二维码、已配对的手机与连接状态': '모바일 링크: QR 코드, 페어링된 휴대폰 및 링크 상태',
    '此电脑尚未登记': '이 컴퓨터는 등록되지 않았습니다',
    '此电脑尚未登记。请使用命令行完成登记：': '이 컴퓨터는 등록되지 않았습니다. 명령줄에서 등록하세요:',
    '登记此电脑以连接中转服务器。': '이 컴퓨터를 등록하여 릴레이에 연결하세요.',
    '此电脑已登记。': '이 컴퓨터는 등록되었습니다.',
    '中转地址': '릴레이 주소',
    '中转服务器': '릴레이',
    '已预填，可修改。': '미리 채워짐; 편집 가능.',
    '由配置指定，不可修改。': '구성에서 설정됨; 편집할 수 없습니다.',
    '请输入中转地址。': '릴레이 주소를 입력하세요.',
    '中转地址无效。': '릴레이 주소가 유효하지 않습니다.',
    '请输入有效的中转地址。': '유효한 릴레이 주소를 입력하세요.',
    '尝试次数过多，请稍后重试。': '시도 횟수가 너무 많습니다. 나중에 다시 시도하세요.',
    '中转服务器未响应，请稍后重试。': '릴레이가 응답하지 않았습니다. 나중에 다시 시도하세요.',
    '中转服务器登记失败，请稍后重试。': '릴레이가 등록을 거부했습니다. 나중에 다시 시도하세요.',
    '中转服务器返回了无法识别的响应。': '릴레이가 알 수 없는 응답을 반환했습니다.',
    '连接器正在停止，请稍后重试。': '커넥터가 중지 중입니다. 나중에 다시 시도하세요.',
    '连接器内部错误，请稍后重试。': '내부 커넥터 오류입니다. 나중에 다시 시도하세요.',
    '登记信息未能保存到此电脑，请检查磁盘权限。': '등록을 저장할 수 없습니다. 디스크 권한을 확인하세요.',
    '登记后将自动连接。': '등록되면 자동으로 연결됩니다.',
    '登记失败，请重试。': '등록에 실패했습니다. 다시 시도하세요.',
    '正在登记…': '등록 중…',
    '正在获取…': '가져오는 중…',
    '正在读取状态…': '상태 읽는 중…',
    '正在连接…': '연결 중…',
    '登记': '등록',
    '重试': '다시 시도',
    '无法读取连接状态。': '링크 상태를 읽을 수 없습니다.',
    '无法连接中转服务器，请检查地址与网络。': '릴레이에 연결할 수 없습니다. 주소와 네트워크를 확인하세요.',
    '状态未知': '알 수 없는 상태',
    '已连接': '연결됨',
    '在线': '온라인',
    '离线': '오프라인',
    '未连接，正在重新连接': '연결되지 않음, 다시 연결 중',
    '连接器已停用': '커넥터 비활성화됨',
    '连接器已停用。': '커넥터가 비활성화되었습니다.',
    '连接器已停用。请在插件配置中启用后重试。': '커넥터가 비활성화되었습니다. 플러그인 구성에서 활성화한 후 다시 시도하세요.',
    '配对二维码': '페어링 QR 코드',
    '获取配对码': '페어링 코드 받기',
    '暂无配对码。': '아직 페어링 코드가 없습니다.',
    '复制配对码': '페어링 코드 복사',
    '已复制': '복사됨',
    '重新生成': '재생성',
    '长期有效直到重新生成': '재생성할 때까지 유효',
    '已配对设备': '페어링된 기기',
    '暂无已配对设备': '페어링된 기기 없음',
    '暂无已配对设备。': '페어링된 기기가 없습니다.',
    '无法读取全部已配对设备。': '전체 기기 목록을 읽을 수 없습니다.',
    '撤销中…': '해지 중…',
    '撤销失败，请稍后重试。': '해지에 실패했습니다. 나중에 다시 시도하세요.',
    '撤销设备': '기기 해지',
    '撤销这台设备': '이 기기 해지',
    '撤销这台设备？': '이 기기를 해지하시겠습니까?',
    '这台设备不属于此电脑。': '이 기기는 이 컴퓨터에 속하지 않습니다.',
    '设备不存在或已被撤销。': '기기가 존재하지 않거나 이미 해지되었습니다.',
    '撤销': '해지',
    '这台设备': '이 기기',
    '设备': '기기',
    '未命名设备': '이름 없는 기기',
    '关闭': '닫기',
    '取消': '취소',
    '完成': '완료',
    '尚未安装 iOS App？': '아직 iOS 앱이 없나요?',
    '安装 DSHM': 'DSHM 설치',
    '查看安装方式': '설치 방법 보기',
    '打开 DSHM，扫描电脑上的配对二维码。': 'DSHM을 열고 이 컴퓨터의 QR 코드를 스캔하세요.',
    '在 iPhone 或 iPad 上通过 TestFlight 安装。': 'TestFlight로 iPhone 또는 iPad에 설치하세요.',
    '从 App Store 安装 TestFlight。': 'App Store에서 TestFlight를 설치하세요.',
    '打开 TestFlight 邀请链接，安装 DSHM。': 'TestFlight 초대 링크를 열고 DSHM을 설치하세요.',
    '需要 iOS 17、iPadOS 17 或更高版本。': 'iOS 17, iPadOS 17 이상이 필요합니다.',
    '命令行登记（适用于无界面环境）': '명령줄 등록(헤드리스)',
    '上次错误': '마지막 오류',
    'dsh-mobile-link enroll --relay <中转地址>': 'dsh-mobile-link enroll --relay <relay-address>',
    'wss://<中转地址>/dsh-link': 'wss://<relay>/dsh-link',
    'GitHub 仓库': 'GitHub 저장소',
    '欢迎在 GitHub 上为项目加星标。': '도움이 되셨다면 GitHub에서 프로젝트에 별을 눌러 주세요.',
    '官方原子组件不可用，移动端连接入口未注册': '공식 프리미티브를 사용할 수 없어 항목이 등록되지 않았습니다',
    '连不上本机连接器：${error}': '로컬 커넥터에 연결할 수 없습니다: ${error}',
    '面板状态层没起来：${error}': '상태 계층이 시작되지 않았습니다: ${error}',
    '小窗没注册上：${error}': '패널이 등록되지 않았습니다: ${error}',
    '侧栏入口没注册上：${error}': '사이드바 항목이 등록되지 않았습니다: ${error}',
    '连接器应答 HTTP ${status}': '커넥터가 HTTP ${status}로 응답했습니다',
    '连接器应答无法解析（HTTP ${status}）': '커넥터 응답을 읽을 수 없습니다 (HTTP ${status})',
    '“${name}”将无法继续连接。需要重新扫码才能再次配对。': '“${name}”은(는) 더 이상 연결되지 않습니다. 코드를 다시 스캔하여 페어링하세요.',
    '${online} 台在线': '${online}개 온라인',
    '${total} 台在线': '${total}개 온라인',
    '${online} 台在线，共 ${total} 台': '${total}개 중 ${online}개 온라인',
    '${online} 台在线，共 ${total} 台已配对': '페어링된 ${total}개 중 ${online}개 온라인',
    '有效期至 ${hasta}（剩余 ${resto}）': '${hasta}까지 유효 (${resto} 남음)',
  },
  'pt-BR': {
    '手机 App 需更新到 ${version}': 'O app do telefone precisa ser atualizado para ${version}',
    '检查': 'Verificar',
    '移除旧版本': 'Remover versão anterior',
    '安装新版本': 'Instalar nova versão',
    '恢复旧版本': 'Restaurar versão anterior',
    '当前为 Git 安装，请在插件页更新。': 'Instalação via Git; atualize na página de plugins.',
    '当前为本地链接安装，不能通过面板更新。': 'Instalação por link local; não é possível atualizar pelo painel.',
    '当前为本地文件安装，不能通过面板更新。': 'Instalação por arquivo local; não é possível atualizar pelo painel.',
    '当前安装方式不支持面板内更新。': 'Esta instalação não pode ser atualizada pelo painel.',
    '无法检查更新：${message}': 'Não foi possível verificar atualizações: ${message}',
    '找不到连接器插件记录。': 'Registro do plugin conector não encontrado.',
    '更新失败：${message}': 'Falha na atualização: ${message}',
    '更新已完成：${version}': 'Atualizado para ${version}',
    '需要重启 DSH 才能生效。': 'Reinicie o DSH para aplicar esta alteração.',
    '更新未完成，当前仍为 ${version}。': 'A atualização não foi concluída; ainda está em ${version}.',
    '无法确认更新结果，请再次检查。': 'Não foi possível confirmar o resultado; verifique novamente.',
    '版本更新': 'Atualização de versão',
    '当前版本：${version}': 'Versão atual: ${version}',
    '正在检查更新…': 'Verificando atualizações…',
    '发现新版本 ${version}': 'Nova versão disponível: ${version}',
    '更新到 ${version}': 'Atualizar para ${version}',
    '已是最新版本': 'Você está na versão mais recente',
    '正在更新…': 'Atualizando…',
    '更新中：${step}': 'Atualizando: ${step}',
    '检查更新': 'Verificar atualizações',
    '（已配对 ${paired}/${max}）': '(pareados ${paired}/${max})',
    '移动端连接': 'Link móvel',
    '移动端连接：二维码、已配对的手机与连接状态': 'Link móvel: código QR, celulares pareados e status do link',
    '此电脑尚未登记': 'Este computador não está registrado',
    '此电脑尚未登记。请使用命令行完成登记：': 'Este computador não está registrado. Registre-o pela linha de comando:',
    '登记此电脑以连接中转服务器。': 'Registre este computador para conectar-se ao relay.',
    '此电脑已登记。': 'Este computador está registrado.',
    '中转地址': 'Endereço do relay',
    '中转服务器': 'Relay',
    '已预填，可修改。': 'Pré-preenchido; editável.',
    '由配置指定，不可修改。': 'Definido pela configuração; não editável.',
    '请输入中转地址。': 'Digite o endereço do relay.',
    '中转地址无效。': 'O endereço do relay não é válido.',
    '请输入有效的中转地址。': 'Digite um endereço de relay válido.',
    '尝试次数过多，请稍后重试。': 'Muitas tentativas; tente novamente mais tarde.',
    '中转服务器未响应，请稍后重试。': 'O relay não respondeu; tente novamente mais tarde.',
    '中转服务器登记失败，请稍后重试。': 'O relay recusou o registro; tente novamente mais tarde.',
    '中转服务器返回了无法识别的响应。': 'O relay retornou uma resposta desconhecida.',
    '连接器正在停止，请稍后重试。': 'O conector está parando; tente novamente mais tarde.',
    '连接器内部错误，请稍后重试。': 'Erro interno do conector; tente novamente mais tarde.',
    '登记信息未能保存到此电脑，请检查磁盘权限。': 'Não foi possível salvar o registro; verifique as permissões do disco.',
    '登记后将自动连接。': 'Ele se conecta automaticamente após o registro.',
    '登记失败，请重试。': 'Falha no registro; tente novamente.',
    '正在登记…': 'Registrando…',
    '正在获取…': 'Buscando…',
    '正在读取状态…': 'Lendo status…',
    '正在连接…': 'Conectando…',
    '登记': 'Registrar',
    '重试': 'Tentar novamente',
    '无法读取连接状态。': 'Não foi possível ler o status do link.',
    '无法连接中转服务器，请检查地址与网络。': 'Não foi possível alcançar o relay; verifique o endereço e a rede.',
    '状态未知': 'Estado desconhecido',
    '已连接': 'Conectado',
    '在线': 'online',
    '离线': 'offline',
    '未连接，正在重新连接': 'Desconectado, reconectando',
    '连接器已停用': 'Conector desabilitado',
    '连接器已停用。': 'Conector desabilitado.',
    '连接器已停用。请在插件配置中启用后重试。': 'Conector desabilitado. Habilite-o na configuração do plugin e tente novamente.',
    '配对二维码': 'Código QR de pareamento',
    '获取配对码': 'Obter código de pareamento',
    '暂无配对码。': 'Nenhum código de pareamento ainda.',
    '复制配对码': 'Copiar código de pareamento',
    '已复制': 'Copiado',
    '重新生成': 'Regenerar',
    '长期有效直到重新生成': 'Válido até ser regenerado',
    '已配对设备': 'Dispositivos pareados',
    '暂无已配对设备': 'Nenhum dispositivo pareado',
    '暂无已配对设备。': 'Nenhum dispositivo pareado.',
    '无法读取全部已配对设备。': 'Não foi possível ler a lista completa de dispositivos.',
    '撤销中…': 'Revogando…',
    '撤销失败，请稍后重试。': 'Falha na revogação; tente novamente mais tarde.',
    '撤销设备': 'Revogar dispositivo',
    '撤销这台设备': 'Revogar este dispositivo',
    '撤销这台设备？': 'Revogar este dispositivo?',
    '这台设备不属于此电脑。': 'Este dispositivo não pertence a este computador.',
    '设备不存在或已被撤销。': 'O dispositivo não existe ou já foi revogado.',
    '撤销': 'Revogar',
    '这台设备': 'este dispositivo',
    '设备': 'Dispositivo',
    '未命名设备': 'Dispositivo sem nome',
    '关闭': 'Fechar',
    '取消': 'Cancelar',
    '完成': 'Concluir',
    '尚未安装 iOS App？': 'Ainda não tem o app para iOS?',
    '安装 DSHM': 'Instalar o DSHM',
    '查看安装方式': 'Veja como instalar',
    '打开 DSHM，扫描电脑上的配对二维码。': 'Abra o DSHM e escaneie o código QR neste computador.',
    '在 iPhone 或 iPad 上通过 TestFlight 安装。': 'Instale-o no iPhone ou iPad com o TestFlight.',
    '从 App Store 安装 TestFlight。': 'Instale o TestFlight pela App Store.',
    '打开 TestFlight 邀请链接，安装 DSHM。': 'Abra o link de convite do TestFlight e instale o DSHM.',
    '需要 iOS 17、iPadOS 17 或更高版本。': 'Requer iOS 17, iPadOS 17 ou posterior.',
    '命令行登记（适用于无界面环境）': 'Registro por linha de comando (headless)',
    '上次错误': 'Último erro',
    'dsh-mobile-link enroll --relay <中转地址>': 'dsh-mobile-link enroll --relay <relay-address>',
    'wss://<中转地址>/dsh-link': 'wss://<relay>/dsh-link',
    'GitHub 仓库': 'Repositório no GitHub',
    '欢迎在 GitHub 上为项目加星标。': 'Se ajudar, dê uma estrela no projeto no GitHub.',
    '官方原子组件不可用，移动端连接入口未注册': 'Primitivas oficiais indisponíveis; a entrada não foi registrada',
    '连不上本机连接器：${error}': 'Não é possível alcançar o conector local: ${error}',
    '面板状态层没起来：${error}': 'A camada de status não iniciou: ${error}',
    '小窗没注册上：${error}': 'O painel não foi registrado: ${error}',
    '侧栏入口没注册上：${error}': 'A entrada da barra lateral não foi registrada: ${error}',
    '连接器应答 HTTP ${status}': 'O conector respondeu HTTP ${status}',
    '连接器应答无法解析（HTTP ${status}）': 'Resposta ilegível do conector (HTTP ${status})',
    '“${name}”将无法继续连接。需要重新扫码才能再次配对。': '“${name}” não se conectará mais. Escaneie o código novamente para pareá-lo.',
    '${online} 台在线': '${online} online',
    '${total} 台在线': '${total} online',
    '${online} 台在线，共 ${total} 台': '${online} de ${total} online',
    '${online} 台在线，共 ${total} 台已配对': '${online} de ${total} pareados online',
    '有效期至 ${hasta}（剩余 ${resto}）': 'Válido até ${hasta} (faltam ${resto})',
  },
  fr: {
    '手机 App 需更新到 ${version}': 'L’app du téléphone doit être mise à jour vers ${version}',
    '检查': 'Vérifier',
    '移除旧版本': 'Supprimer l’ancienne version',
    '安装新版本': 'Installer la nouvelle version',
    '恢复旧版本': 'Restaurer l’ancienne version',
    '当前为 Git 安装，请在插件页更新。': 'Installation Git ; mettez-la à jour depuis la page des plugins.',
    '当前为本地链接安装，不能通过面板更新。': 'Installation par lien local ; impossible de la mettre à jour depuis le panneau.',
    '当前为本地文件安装，不能通过面板更新。': 'Installation par fichier local ; impossible de la mettre à jour depuis le panneau.',
    '当前安装方式不支持面板内更新。': 'Ce mode d’installation ne permet pas la mise à jour depuis le panneau.',
    '无法检查更新：${message}': 'Impossible de vérifier les mises à jour : ${message}',
    '找不到连接器插件记录。': 'Enregistrement du plugin connecteur introuvable.',
    '更新失败：${message}': 'Échec de la mise à jour : ${message}',
    '更新已完成：${version}': 'Mis à jour vers ${version}',
    '需要重启 DSH 才能生效。': 'Redémarrez DSH pour appliquer cette modification.',
    '更新未完成，当前仍为 ${version}。': 'La mise à jour n’a pas abouti ; vous êtes toujours sur ${version}.',
    '无法确认更新结果，请再次检查。': 'Impossible de confirmer le résultat ; vérifiez à nouveau.',
    '版本更新': 'Mise à jour de version',
    '当前版本：${version}': 'Version actuelle : ${version}',
    '正在检查更新…': 'Vérification des mises à jour…',
    '发现新版本 ${version}': 'Nouvelle version disponible : ${version}',
    '更新到 ${version}': 'Mettre à jour vers ${version}',
    '已是最新版本': 'Vous êtes sur la dernière version',
    '正在更新…': 'Mise à jour…',
    '更新中：${step}': 'Mise à jour : ${step}',
    '检查更新': 'Vérifier les mises à jour',
    '（已配对 ${paired}/${max}）': '(appairés ${paired}/${max})',
    '移动端连接': 'Lien mobile',
    '移动端连接：二维码、已配对的手机与连接状态': 'Lien mobile : code QR, téléphones appairés et état du lien',
    '此电脑尚未登记': 'Cet ordinateur n\'est pas enregistré',
    '此电脑尚未登记。请使用命令行完成登记：': 'Cet ordinateur n\'est pas enregistré. Enregistrez-le depuis la ligne de commande :',
    '登记此电脑以连接中转服务器。': 'Enregistrez cet ordinateur pour vous connecter au relais.',
    '此电脑已登记。': 'Cet ordinateur est enregistré.',
    '中转地址': 'Adresse du relais',
    '中转服务器': 'Relais',
    '已预填，可修改。': 'Préremplie ; modifiable.',
    '由配置指定，不可修改。': 'Définie par la configuration ; non modifiable.',
    '请输入中转地址。': 'Saisissez l\'adresse du relais.',
    '中转地址无效。': 'L\'adresse du relais n\'est pas valide.',
    '请输入有效的中转地址。': 'Saisissez une adresse de relais valide.',
    '尝试次数过多，请稍后重试。': 'Trop de tentatives ; réessayez plus tard.',
    '中转服务器未响应，请稍后重试。': 'Le relais n\'a pas répondu ; réessayez plus tard.',
    '中转服务器登记失败，请稍后重试。': 'Le relais a refusé l\'enregistrement ; réessayez plus tard.',
    '中转服务器返回了无法识别的响应。': 'Le relais a renvoyé une réponse inconnue.',
    '连接器正在停止，请稍后重试。': 'Le connecteur s\'arrête ; réessayez plus tard.',
    '连接器内部错误，请稍后重试。': 'Erreur interne du connecteur ; réessayez plus tard.',
    '登记信息未能保存到此电脑，请检查磁盘权限。': 'L\'enregistrement n\'a pas pu être sauvegardé ; vérifiez les permissions du disque.',
    '登记后将自动连接。': 'Il se connecte automatiquement une fois enregistré.',
    '登记失败，请重试。': 'Échec de l\'enregistrement ; réessayez.',
    '正在登记…': 'Enregistrement…',
    '正在获取…': 'Récupération…',
    '正在读取状态…': 'Lecture de l\'état…',
    '正在连接…': 'Connexion…',
    '登记': 'Enregistrer',
    '重试': 'Réessayer',
    '无法读取连接状态。': 'Impossible de lire l\'état du lien.',
    '无法连接中转服务器，请检查地址与网络。': 'Impossible de joindre le relais ; vérifiez l\'adresse et le réseau.',
    '状态未知': 'État inconnu',
    '已连接': 'Connecté',
    '在线': 'en ligne',
    '离线': 'hors ligne',
    '未连接，正在重新连接': 'Non connecté, reconnexion en cours',
    '连接器已停用': 'Connecteur désactivé',
    '连接器已停用。': 'Connecteur désactivé.',
    '连接器已停用。请在插件配置中启用后重试。': 'Connecteur désactivé. Activez-le dans la configuration du plugin et réessayez.',
    '配对二维码': 'Code QR d\'appairage',
    '获取配对码': 'Obtenir le code d\'appairage',
    '暂无配对码。': 'Aucun code d\'appairage pour l\'instant.',
    '复制配对码': 'Copier le code d\'appairage',
    '已复制': 'Copié',
    '重新生成': 'Régénérer',
    '长期有效直到重新生成': 'Valable jusqu\'à régénération',
    '已配对设备': 'Appareils appairés',
    '暂无已配对设备': 'Aucun appareil appairé',
    '暂无已配对设备。': 'Aucun appareil appairé.',
    '无法读取全部已配对设备。': 'Impossible de lire la liste complète des appareils.',
    '撤销中…': 'Révocation…',
    '撤销失败，请稍后重试。': 'Échec de la révocation ; réessayez plus tard.',
    '撤销设备': 'Révoquer l\'appareil',
    '撤销这台设备': 'Révoquer cet appareil',
    '撤销这台设备？': 'Révoquer cet appareil ?',
    '这台设备不属于此电脑。': 'Cet appareil n\'appartient pas à cet ordinateur.',
    '设备不存在或已被撤销。': 'L\'appareil n\'existe pas ou a déjà été révoqué.',
    '撤销': 'Révoquer',
    '这台设备': 'cet appareil',
    '设备': 'Appareil',
    '未命名设备': 'Appareil sans nom',
    '关闭': 'Fermer',
    '取消': 'Annuler',
    '完成': 'Terminé',
    '尚未安装 iOS App？': 'Pas encore d\'application iOS ?',
    '安装 DSHM': 'Installer DSHM',
    '查看安装方式': 'Voir comment l\'installer',
    '打开 DSHM，扫描电脑上的配对二维码。': 'Ouvrez DSHM et scannez le code QR sur cet ordinateur.',
    '在 iPhone 或 iPad 上通过 TestFlight 安装。': 'Installez-la sur iPhone ou iPad avec TestFlight.',
    '从 App Store 安装 TestFlight。': 'Installez TestFlight depuis l\'App Store.',
    '打开 TestFlight 邀请链接，安装 DSHM。': 'Ouvrez le lien d\'invitation TestFlight et installez DSHM.',
    '需要 iOS 17、iPadOS 17 或更高版本。': 'Nécessite iOS 17, iPadOS 17 ou une version ultérieure.',
    '命令行登记（适用于无界面环境）': 'Enregistrement en ligne de commande (sans interface)',
    '上次错误': 'Dernière erreur',
    'dsh-mobile-link enroll --relay <中转地址>': 'dsh-mobile-link enroll --relay <relay-address>',
    'wss://<中转地址>/dsh-link': 'wss://<relay>/dsh-link',
    'GitHub 仓库': 'Dépôt GitHub',
    '欢迎在 GitHub 上为项目加星标。': 'Si cela vous aide, ajoutez une étoile au projet sur GitHub.',
    '官方原子组件不可用，移动端连接入口未注册': 'Primitives officielles indisponibles ; l\'entrée n\'a pas été enregistrée',
    '连不上本机连接器：${error}': 'Impossible de joindre le connecteur local : ${error}',
    '面板状态层没起来：${error}': 'La couche d\'état ne s\'est pas initialisée : ${error}',
    '小窗没注册上：${error}': 'Le panneau n\'a pas été enregistré : ${error}',
    '侧栏入口没注册上：${error}': 'L\'entrée de la barre latérale n\'a pas été enregistrée : ${error}',
    '连接器应答 HTTP ${status}': 'Le connecteur a répondu HTTP ${status}',
    '连接器应答无法解析（HTTP ${status}）': 'Réponse illisible du connecteur (HTTP ${status})',
    '“${name}”将无法继续连接。需要重新扫码才能再次配对。': '« ${name} » ne se connectera plus. Scannez à nouveau le code pour l\'appairer.',
    '${online} 台在线': '${online} en ligne',
    '${total} 台在线': '${total} en ligne',
    '${online} 台在线，共 ${total} 台': '${online} sur ${total} en ligne',
    '${online} 台在线，共 ${total} 台已配对': '${online} sur ${total} appairés en ligne',
    '有效期至 ${hasta}（剩余 ${resto}）': 'Valable jusqu\'à ${hasta} (${resto} restant)',
  },
  de: {
    '手机 App 需更新到 ${version}': 'Die Smartphone-App muss auf ${version} aktualisiert werden',
    '检查': 'Prüfen',
    '移除旧版本': 'Alte Version entfernen',
    '安装新版本': 'Neue Version installieren',
    '恢复旧版本': 'Alte Version wiederherstellen',
    '当前为 Git 安装，请在插件页更新。': 'Git-Installation; bitte auf der Plugins-Seite aktualisieren.',
    '当前为本地链接安装，不能通过面板更新。': 'Lokale Link-Installation; über das Panel nicht aktualisierbar.',
    '当前为本地文件安装，不能通过面板更新。': 'Lokale Datei-Installation; über das Panel nicht aktualisierbar.',
    '当前安装方式不支持面板内更新。': 'Diese Installationsart unterstützt keine Aktualisierung über das Panel.',
    '无法检查更新：${message}': 'Updates konnten nicht geprüft werden: ${message}',
    '找不到连接器插件记录。': 'Eintrag des Konnektor-Plugins nicht gefunden.',
    '更新失败：${message}': 'Update fehlgeschlagen: ${message}',
    '更新已完成：${version}': 'Auf ${version} aktualisiert',
    '需要重启 DSH 才能生效。': 'DSH muss neu gestartet werden, damit die Änderung wirksam wird.',
    '更新未完成，当前仍为 ${version}。': 'Update nicht abgeschlossen; noch auf ${version}.',
    '无法确认更新结果，请再次检查。': 'Update-Ergebnis konnte nicht bestätigt werden; bitte erneut prüfen.',
    '版本更新': 'Versionsaktualisierung',
    '当前版本：${version}': 'Aktuelle Version: ${version}',
    '正在检查更新…': 'Updates werden geprüft…',
    '发现新版本 ${version}': 'Neue Version verfügbar: ${version}',
    '更新到 ${version}': 'Auf ${version} aktualisieren',
    '已是最新版本': 'Sie verwenden die neueste Version',
    '正在更新…': 'Wird aktualisiert…',
    '更新中：${step}': 'Wird aktualisiert: ${step}',
    '检查更新': 'Updates prüfen',
    '（已配对 ${paired}/${max}）': '(gekoppelt: ${paired}/${max})',
    '移动端连接': 'Mobile Verbindung',
    '移动端连接：二维码、已配对的手机与连接状态': 'Mobile Verbindung: QR-Code, gekoppelte Telefone und Verbindungsstatus',
    '此电脑尚未登记': 'Dieser Computer ist nicht registriert',
    '此电脑尚未登记。请使用命令行完成登记：': 'Dieser Computer ist nicht registriert. Registrieren Sie ihn über die Befehlszeile:',
    '登记此电脑以连接中转服务器。': 'Registrieren Sie diesen Computer, um eine Verbindung zum Relay herzustellen.',
    '此电脑已登记。': 'Dieser Computer ist registriert.',
    '中转地址': 'Relay-Adresse',
    '中转服务器': 'Relay',
    '已预填，可修改。': 'Vorausgefüllt; bearbeitbar.',
    '由配置指定，不可修改。': 'Durch die Konfiguration festgelegt; nicht bearbeitbar.',
    '请输入中转地址。': 'Geben Sie die Relay-Adresse ein.',
    '中转地址无效。': 'Die Relay-Adresse ist nicht gültig.',
    '请输入有效的中转地址。': 'Geben Sie eine gültige Relay-Adresse ein.',
    '尝试次数过多，请稍后重试。': 'Zu viele Versuche; versuchen Sie es später erneut.',
    '中转服务器未响应，请稍后重试。': 'Das Relay hat nicht geantwortet; versuchen Sie es später erneut.',
    '中转服务器登记失败，请稍后重试。': 'Das Relay hat die Registrierung abgelehnt; versuchen Sie es später erneut.',
    '中转服务器返回了无法识别的响应。': 'Das Relay hat eine unbekannte Antwort zurückgegeben.',
    '连接器正在停止，请稍后重试。': 'Der Connector wird beendet; versuchen Sie es später erneut.',
    '连接器内部错误，请稍后重试。': 'Interner Connector-Fehler; versuchen Sie es später erneut.',
    '登记信息未能保存到此电脑，请检查磁盘权限。': 'Die Registrierung konnte nicht gespeichert werden; prüfen Sie die Datenträgerberechtigungen.',
    '登记后将自动连接。': 'Die Verbindung wird nach der Registrierung automatisch hergestellt.',
    '登记失败，请重试。': 'Registrierung fehlgeschlagen; versuchen Sie es erneut.',
    '正在登记…': 'Wird registriert …',
    '正在获取…': 'Wird abgerufen …',
    '正在读取状态…': 'Status wird gelesen …',
    '正在连接…': 'Verbindung wird hergestellt …',
    '登记': 'Registrieren',
    '重试': 'Erneut versuchen',
    '无法读取连接状态。': 'Der Verbindungsstatus konnte nicht gelesen werden.',
    '无法连接中转服务器，请检查地址与网络。': 'Das Relay war nicht erreichbar; überprüfen Sie die Adresse und das Netzwerk.',
    '状态未知': 'Unbekannter Status',
    '已连接': 'Verbunden',
    '在线': 'online',
    '离线': 'offline',
    '未连接，正在重新连接': 'Nicht verbunden, Verbindung wird wiederhergestellt',
    '连接器已停用': 'Connector deaktiviert',
    '连接器已停用。': 'Connector deaktiviert.',
    '连接器已停用。请在插件配置中启用后重试。': 'Connector deaktiviert. Aktivieren Sie ihn in der Plugin-Konfiguration und versuchen Sie es erneut.',
    '配对二维码': 'Kopplungs-QR-Code',
    '获取配对码': 'Kopplungscode abrufen',
    '暂无配对码。': 'Noch kein Kopplungscode.',
    '复制配对码': 'Kopplungscode kopieren',
    '已复制': 'Kopiert',
    '重新生成': 'Neu generieren',
    '长期有效直到重新生成': 'Gültig bis zur Neugenerierung',
    '已配对设备': 'Gekoppelte Geräte',
    '暂无已配对设备': 'Keine gekoppelten Geräte',
    '暂无已配对设备。': 'Keine gekoppelten Geräte.',
    '无法读取全部已配对设备。': 'Die vollständige Geräteliste konnte nicht gelesen werden.',
    '撤销中…': 'Wird widerrufen …',
    '撤销失败，请稍后重试。': 'Widerruf fehlgeschlagen; versuchen Sie es später erneut.',
    '撤销设备': 'Gerät widerrufen',
    '撤销这台设备': 'Dieses Gerät widerrufen',
    '撤销这台设备？': 'Dieses Gerät widerrufen?',
    '这台设备不属于此电脑。': 'Dieses Gerät gehört nicht zu diesem Computer.',
    '设备不存在或已被撤销。': 'Das Gerät existiert nicht oder wurde bereits widerrufen.',
    '撤销': 'Widerrufen',
    '这台设备': 'dieses Gerät',
    '设备': 'Gerät',
    '未命名设备': 'Unbenanntes Gerät',
    '关闭': 'Schließen',
    '取消': 'Abbrechen',
    '完成': 'Fertig',
    '尚未安装 iOS App？': 'Noch keine iOS-App?',
    '安装 DSHM': 'DSHM installieren',
    '查看安装方式': 'Installationsanleitung ansehen',
    '打开 DSHM，扫描电脑上的配对二维码。': 'Öffnen Sie DSHM und scannen Sie den QR-Code auf diesem Computer.',
    '在 iPhone 或 iPad 上通过 TestFlight 安装。': 'Installieren Sie es mit TestFlight auf iPhone oder iPad.',
    '从 App Store 安装 TestFlight。': 'Installieren Sie TestFlight aus dem App Store.',
    '打开 TestFlight 邀请链接，安装 DSHM。': 'Öffnen Sie den TestFlight-Einladungslink und installieren Sie DSHM.',
    '需要 iOS 17、iPadOS 17 或更高版本。': 'Erfordert iOS 17, iPadOS 17 oder neuer.',
    '命令行登记（适用于无界面环境）': 'Befehlszeilen-Registrierung (headless)',
    '上次错误': 'Letzter Fehler',
    'dsh-mobile-link enroll --relay <中转地址>': 'dsh-mobile-link enroll --relay <relay-address>',
    'wss://<中转地址>/dsh-link': 'wss://<relay>/dsh-link',
    'GitHub 仓库': 'GitHub-Repository',
    '欢迎在 GitHub 上为项目加星标。': 'Wenn es Ihnen hilft, geben Sie dem Projekt auf GitHub einen Stern.',
    '官方原子组件不可用，移动端连接入口未注册': 'Offizielle Basisfunktionen nicht verfügbar; der Eintrag wurde nicht registriert.',
    '连不上本机连接器：${error}': 'Der lokale Connector ist nicht erreichbar: ${error}',
    '面板状态层没起来：${error}': 'Die Statusebene konnte nicht gestartet werden: ${error}',
    '小窗没注册上：${error}': 'Das Panel wurde nicht registriert: ${error}',
    '侧栏入口没注册上：${error}': 'Der Seitenleisten-Eintrag wurde nicht registriert: ${error}',
    '连接器应答 HTTP ${status}': 'Der Connector antwortete mit HTTP ${status}',
    '连接器应答无法解析（HTTP ${status}）': 'Nicht lesbare Connector-Antwort (HTTP ${status})',
    '“${name}”将无法继续连接。需要重新扫码才能再次配对。': '„${name}“ wird sich nicht mehr verbinden. Scannen Sie den Code erneut, um es zu koppeln.',
    '${online} 台在线': '${online} online',
    '${total} 台在线': '${total} online',
    '${online} 台在线，共 ${total} 台': '${online} von ${total} online',
    '${online} 台在线，共 ${total} 台已配对': '${online} von ${total} gekoppelten Geräten online',
    '有效期至 ${hasta}（剩余 ${resto}）': 'Gültig bis ${hasta} (noch ${resto})',
  },
}

/**
 * 界面语言：宿主能表达就用宿主；宿主表达不了用户要的语言（例如宿主只有 zh / en 而浏览器报
 * es）时，由面板补上自己有词表的那一档。宿主将来支持西语，面板会自动回到宿主，不需要再改。
 * 宿主没有 locale 服务（旧宿主、纯浏览器调试）时完全按浏览器语言，行为与改动前一致。
 */
const PANEL_LOCALES = ['zh', 'en', 'es', 'zh-Hant', 'ja', 'ko', 'pt-BR', 'fr', 'de']

function baseLanguage(tag) {
  const value = String(tag ?? '').trim().toLowerCase()
  return value ? value.split('-')[0] : ''
}

/** 面板有词表的语言档；没有词表返回 null。 */
function panelLocaleOf(tag) {
  const raw = String(tag ?? '').trim().toLowerCase()
  if (raw.startsWith('zh-hant') || raw.startsWith('zh-tw') || raw.startsWith('zh-hk')) return 'zh-Hant'
  if (raw.startsWith('pt')) return 'pt-BR'
  const base = baseLanguage(raw)
  return PANEL_LOCALES.includes(base) ? base : null
}

/** 浏览器要的语言，按优先级排开；桌面版的这一串由宿主启动参数决定，这里只读。 */
function browserLanguages() {
  if (typeof navigator === 'undefined') return []
  const list = Array.isArray(navigator.languages) && navigator.languages.length > 0
    ? navigator.languages
    : [navigator.language]
  return list.filter((tag) => typeof tag === 'string' && tag)
}

/** 宿主 locale 快照；没有 locale 服务的宿主返回 null。 */
/** 宿主自己维护的 `<html lang>`：locale 服务切换语言时会同步写它，服务取不到时用它兜底。 */
function documentLanguage() {
  if (typeof document === 'undefined') return null
  const lang = document?.documentElement?.lang
  return typeof lang === 'string' && lang ? lang : null
}

/** 宿主切换语言时会同步改写 `<html lang>`；订阅它，比"等服务挂到 ctx 上"可靠。 */
function watchDocumentLanguage(onChange) {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined'
      || !document.documentElement) return null
  const observer = new MutationObserver(() => onChange())
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })
  return () => observer.disconnect()
}

function hostSnapshot(ctx) {
  try {
    // 直属性与 `get` 两种取法都试：不同宿主版本里 locale 服务挂上的时机不同。
    const service = ctx?.locale ?? ctx?.get?.('locale')
    const snapshot = service?.getSnapshot?.()
    return snapshot && typeof snapshot === 'object' ? snapshot : null
  } catch {
    return null
  }
}

function resolveLocale(ctx) {
  const snapshot = hostSnapshot(ctx)
  const hostActive = (typeof snapshot?.active === 'string' && snapshot.active)
    || documentLanguage()
  // 语言表在不同版本里既可能是 `[{ id, label }]` 也可能是纯 id 字符串，两种都认。
  const hostIds = new Set()
  for (const item of Array.isArray(snapshot?.locales) ? snapshot.locales : []) {
    const id = typeof item === 'string' ? item : item?.id
    if (typeof id === 'string' && id) hostIds.add(id)
  }
  // 快照没带语言表（老宿主）时按 DSH 内置的 zh / en 兜底：把"表达不了"误判成"能表达"，
  // 西语就会一直落到 en，面板再也拿不到西语。
  if (hostIds.size === 0) {
    hostIds.add('zh')
    hostIds.add('en')
  }
  const wanted = browserLanguages().find((tag) => baseLanguage(tag)) ?? ''
  const wantedBase = baseLanguage(wanted)
  const hostPanel = hostActive ? panelLocaleOf(hostActive) : null
  const browserPanel = wanted ? panelLocaleOf(wanted) : null
  const hostLeftDefault = baseLanguage(hostActive) === 'en'
  // 宿主还停在默认 en 时，面板可以补浏览器明确要的语言（含 zh-Hant / pt-BR 这类带地区的档）。
  if (hostPanel && (!wantedBase || (hostIds.has(wantedBase) && !hostLeftDefault))) return hostPanel
  if (hostPanel && !(hostLeftDefault && browserPanel)) return hostPanel
  return browserPanel ?? hostPanel ?? 'zh'
}

/** 当前界面语言：`apply` 时按宿主取值，之后由 `locale/change` 改写。 */
let LOCALE = resolveLocale(null)

/** Current-language sentence; `vars` fills the `${name}` placeholders. */
function T(text, vars) {
  const raw = (MESSAGES[LOCALE] && MESSAGES[LOCALE][text]) || text
  if (!vars) return raw
  return raw.replace(/\$\{(\w+)\}/g, (m, key) => (key in vars ? String(vars[key]) : m))
}

/** 入口与标题在渲染时取值，跟随语言变化；不要在模块加载时定死。 */
function panelLabel() {
  return T('移动端连接')
}

function panelTitle() {
  return T('移动端连接：二维码、已配对的手机与连接状态')
}

const PRIMITIVES = '@deepseek-ai/dsh-client-ui-primitives'
/** GitHub 仓库与 iOS 公开测试链接；都只做展示，不参与准入。 */
const GITHUB_URL = 'https://github.com/jayantTang/DSH_Mobile'
const TESTFLIGHT_URL = 'https://testflight.apple.com/join/tHKQsbCk'
/** 小窗打开时的状态轮询间隔；关闭时只为让侧栏状态点别停在旧值上。 */
const OPEN_POLL_MS = 2500
/** 已配对设备全量列表的刷新间隔；在线状态仍由 /status 的 2.5 秒轮询负责。 */
const PAIRED_POLL_MS = 10000
const IDLE_POLL_MS = 20000
/** 剩余寿命低于这个值就换一张：只剩几秒的码，扫它失败的原因用户看不见。 */
const CODE_FLOOR_MS = 60 * 1000
/** 向宿主请求的码长；宿主与中转各自还有兜底上限。 */
const CODE_TTL_MS = 10 * 60 * 1000
/** 「已复制」提示的停留时间。 */
const COPIED_MS = 2000
/** 版式。颜色与圆角取官方 token 并带兜底值：插件可能装在没有这些变量的宿主上。 */
const CSS = [
  // 官方 Button 的 `.button` 也是单类选择器且样式后写；重复类名提高优先级，否则宿主会把入口居中。
  '.dsh-mobile-link-entry.dsh-mobile-link-entry{display:flex;align-items:center;justify-content:flex-start;gap:8px;width:100%;font-size:13px}',
  '.dsh-mobile-link-entry-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.dsh-mobile-link-dialog{width:min(420px,94vw);max-height:calc(100dvh - 2 * max(24px,var(--dsh-frame-overlay-top,24px)))}',
  '.dsh-mobile-link-content{flex:1 1 auto;min-height:0}',
  '.dsh-mobile-link-shell{position:relative;display:flex;flex-direction:column;flex:1 1 auto;min-height:0}',
  // 官方 Modal 不限高；正文自己收进可视区。减去的 102px 是官方头部与内边距
  // （22+24+12 的头部、20 的正文上边距、24 的底部内边距）。
  '.dsh-mobile-link-body{position:relative;display:flex;flex-direction:column;gap:12px;max-height:calc(100dvh - 2 * max(24px,var(--dsh-frame-overlay-top,24px)) - 102px);overflow-y:auto;overscroll-behavior:contain}',
  '.dsh-mobile-link-status{display:flex;align-items:center;gap:8px;font-size:13px;font-weight:500}',
  '.dsh-mobile-link-section-title{font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary,inherit)}',
  '.dsh-mobile-link-kv{display:grid;grid-template-columns:auto minmax(0,1fr);gap:8px 16px;font-size:13px}',
  '.dsh-mobile-link-k{color:var(--dsw-alias-label-tertiary,inherit);white-space:nowrap}',
  '.dsh-mobile-link-v{min-width:0;text-align:right;color:var(--dsw-alias-label-primary,inherit);overflow-wrap:anywhere}',
  '.dsh-mobile-link-mono,.dsh-mobile-link-note,.dsh-mobile-link-device-meta{font-size:12px;color:var(--dsw-alias-label-tertiary,inherit)}',
  '.dsh-mobile-link-mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace}',
  '.dsh-mobile-link-card{display:flex;align-items:center;gap:12px;padding:12px;border-radius:12px;background:var(--dsw-alias-bg-module-platform,rgba(15,17,21,.04))}',
  '.dsh-mobile-link-qr{display:block;flex:0 0 auto;width:160px;max-width:100%;height:auto;box-sizing:border-box;padding:10px;border-radius:10px;background:#fff}',
  '.dsh-mobile-link-card-main{display:flex;flex-direction:column;align-items:flex-start;gap:10px;flex:1 1 auto;min-width:0}',
  '.dsh-mobile-link-code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:20px;font-weight:600;letter-spacing:.16em;line-height:1;color:var(--dsw-alias-label-primary,inherit)}',
  '.dsh-mobile-link-count{display:flex;flex-direction:column;align-items:flex-start;gap:6px;width:100%;font-size:12px;color:var(--dsw-alias-label-tertiary,inherit)}',
  '.dsh-mobile-link-count-tag{white-space:nowrap}',
  '.dsh-mobile-link-bar{width:100%;height:3px;border-radius:2px;overflow:hidden;background:var(--dsw-alias-border-secondary,rgba(15,17,21,.12))}',
  '.dsh-mobile-link-bar i{display:block;height:100%;border-radius:2px;background:var(--dsw-alias-state-business-primary,#4176e6);transition:width .9s linear}',
  '.dsh-mobile-link-actions{display:flex;flex-direction:column;align-items:stretch;gap:8px;width:100%}',
  '.dsh-mobile-link-section{display:flex;flex-direction:column;gap:8px}',
  '.dsh-mobile-link-devices{display:flex;flex-direction:column;gap:6px;max-height:184px;overflow:auto}',
  '.dsh-mobile-link-device{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:var(--dsw-alias-bg-module-platform,rgba(15,17,21,.04))}',
  '.dsh-mobile-link-device-name{font-size:13px;font-weight:500}',
  '.dsh-mobile-link-device-line{display:flex;align-items:center;gap:6px;min-width:0}',
  '.dsh-mobile-link-revoke{flex:0 0 auto;margin-left:auto;border:0;background:transparent;padding:4px 0 4px 8px;font:inherit;font-size:12px;color:var(--dsw-alias-label-tertiary,#8a919d);cursor:pointer}',
  '.dsh-mobile-link-revoke:hover{color:var(--dsw-alias-label-secondary,#5f6672)}',
  '.dsh-mobile-link-error{color:var(--dsw-alias-state-error-primary,#d1242f)}',
  '.dsh-mobile-link-note{font-size:12px;line-height:1.65;color:var(--dsw-alias-label-tertiary,inherit)}',
  '.dsh-mobile-link-form{display:flex;flex-direction:column;gap:12px}',
  '.dsh-mobile-link-field{display:flex;flex-direction:column;gap:6px}',
  '.dsh-mobile-link-field>span{width:100%}',
  '.dsh-mobile-link-label{font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary,inherit)}',
  '.dsh-mobile-link-input{width:100%;height:36px;box-sizing:border-box;border:1px solid var(--dsw-alias-border-secondary,rgba(15,17,21,.16));border-radius:8px;padding:0 10px;font-size:13px;font-family:inherit;color:var(--dsw-alias-label-primary,inherit);background:var(--dsw-alias-bg-module-platform,#fff)}',
  '.dsh-mobile-link-input:focus{outline:none;border-color:var(--dsw-alias-state-business-primary,#4176e6);box-shadow:0 0 0 3px rgba(65,118,230,.14)}',
  '.dsh-mobile-link-input[readonly]{opacity:.78}',
  '.dsh-mobile-link-input.dsh-mobile-link-code-input{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em}',
  '.dsh-mobile-link-error-inline{padding:8px 10px;border-radius:8px;font-size:12px;line-height:1.6;color:var(--dsw-alias-state-error-primary,#d1242f);background:var(--dsw-alias-bg-error,rgba(209,36,47,.08))}',
  '.dsh-mobile-link-link{color:var(--dsw-alias-state-business-primary,#4176e6);text-decoration:underline;text-underline-offset:2px}',
  '.dsh-mobile-link-cmd{font-size:11px;line-height:1.65;color:var(--dsw-alias-label-tertiary,inherit)}',
  '.dsh-mobile-link-cmd summary{cursor:pointer;user-select:none}',
  '.dsh-mobile-link-cmd .dsh-mobile-link-mono{margin-top:6px;white-space:nowrap;overflow-x:auto}',
  '.dsh-mobile-link-github{display:flex;flex-direction:column;gap:3px}',
  '.dsh-mobile-link-github-line{display:flex;justify-content:space-between;gap:12px;font-size:13px;align-items:baseline}',
  '.dsh-mobile-link-github-line .dsh-mobile-link-k{color:var(--dsw-alias-label-tertiary,inherit)}',
  '.dsh-mobile-link-github-line a{flex:1 1 auto;min-width:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;color:var(--dsw-alias-state-business-primary,#4176e6);text-decoration:none;text-decoration:underline;text-underline-offset:2px;overflow-wrap:anywhere;word-break:break-all;text-align:right}',
  '.dsh-mobile-link-welcome{font-size:11px;color:var(--dsw-alias-label-tertiary,inherit);text-align:right}',
  '.dsh-mobile-link-ioslink{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 10px;border-radius:9px;background:var(--dsw-alias-bg-module-platform,rgba(15,17,21,.04));font-size:12px;color:var(--dsw-alias-label-secondary,inherit)}',
  '.dsh-mobile-link-ioslink a{color:var(--dsw-alias-state-business-primary,#4176e6);text-decoration:none;font-weight:600;white-space:nowrap}',
  '.dsh-mobile-link-overlay{position:absolute;inset:0;z-index:2;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(23,33,52,.30);border-radius:16px}',
  '.dsh-mobile-link-alert{width:min(360px,100%);display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:12px;background:var(--dsw-alias-bg-module-platform,#fff);border:1px solid var(--dsw-alias-border-secondary,#e2e6ec);box-shadow:0 18px 40px rgba(23,33,52,.20)}',
  '.dsh-mobile-link-alert-title{font-size:14px;font-weight:700}',
  '.dsh-mobile-link-alert-actions{display:flex;gap:10px}',
  '.dsh-mobile-link-alert-actions .dsh-mobile-link-btn{flex:1}',
  '.dsh-mobile-link-guide{width:min(420px,100%);max-height:calc(100% - 36px);overflow:auto;display:flex;flex-direction:column;gap:12px;padding:16px;border-radius:12px;background:var(--dsw-alias-bg-module-platform,#fff);border:1px solid var(--dsw-alias-border-secondary,#e2e6ec);box-shadow:0 18px 40px rgba(23,33,52,.20)}',
  '.dsh-mobile-link-guide-title{font-size:15px;font-weight:700}',
  '.dsh-mobile-link-step{display:flex;gap:9px;align-items:flex-start}',
  '.dsh-mobile-link-step-n{flex:0 0 18px;height:18px;border-radius:50%;background:rgba(65,118,230,.12);color:var(--dsw-alias-state-business-primary,#4176e6);display:grid;place-items:center;font-size:10px;font-weight:700}',
  '.dsh-mobile-link-step-t{font-size:12px;line-height:1.6}',
  '.dsh-mobile-link-testflight{padding:9px;border-radius:8px;background:var(--dsw-alias-bg-module-platform,rgba(15,17,21,.04));font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;color:var(--dsw-alias-state-business-primary,#4176e6);overflow-wrap:anywhere}',
  '.dsh-mobile-link-alert-actions>*{flex:1}',
  '.dsh-mobile-link-danger{height:36px;border:0;border-radius:9px;background:var(--dsw-alias-state-error-primary,#d1242f);color:#fff;font:inherit;font-size:12px;font-weight:600;cursor:pointer}',
  '.dsh-mobile-link-danger:disabled{opacity:.65;cursor:default}',
].join('')

function report(ctx, message) {
  const text = `mobile-link: ${message}`
  try {
    if (typeof ctx?.logger?.warn === 'function') ctx.logger.warn(text)
    else console.warn(text)
  } catch {
    /* 连日志都写不了就算了，不能因此让界面起不来 */
  }
}
function describe(error) {
  return error instanceof Error ? error.message : String(error)
}
/** 样式节点上的"认领者"标记：谁最后认领，谁负责撤。 */
const STYLE_OWNER_ATTR = 'data-owner'
/** 认领序号：同一次 enable 一个 token，跨热更两代不会撞。 */
let styleOwnerSeq = 0

/**
 * 样式表：页面上只留一份，**但所有权要认**。
 *
 * 为什么不能"存在就复用、退场就删"：热更时两代插件可能同时在世，且顺序可能是
 * "新一代先起来认领同一个 `<style>`、上一代后退场"。上一代若无条件删节点，新面板就
 * 变成没有样式的裸 HTML——2026-10-17 owner 看到配对面板"突然不像原版"就是这个。
 * 所以认领时写下自己的 token，退场时只撤自己认领的那一份。
 */
function ensureStyle() {
  if (typeof document === 'undefined' || !document.head) return null
  const token = `o${++styleOwnerSeq}-${Date.now()}`
  let node = document.getElementById(STYLE_ID)
  if (!node) {
    node = document.createElement('style')
    node.id = STYLE_ID
    node.textContent = CSS
    document.head.appendChild(node)
  }
  node.setAttribute?.(STYLE_OWNER_ATTR, token)
  return { node, token }
}

/** 退场：只有这个节点仍归本次 enable 时才撤掉它。 */
function releaseStyle(style) {
  const node = style?.node
  if (!node) return
  if (node.getAttribute?.(STYLE_OWNER_ATTR) !== style.token) return
  node.remove?.()
}
/** 极小的外部状态容器：按钮与小窗是两个独立注册项，需要共享的只有几个字段。 */
function createStore(initial) {
  let state = { ...initial }
  const listeners = new Set()
  return {
    get: () => state,
    set(patch) {
      state = { ...state, ...patch }
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
function useStore(React, store) {
  return React.useSyncExternalStore(store.subscribe, store.get, store.get)
}
/** 一个 GET/POST，把失败统一成带可读 message 的 Error。 */
async function requestJson(path, init) {
  let response
  try {
    response = await fetch(path, init)
  } catch (error) {
    throw new Error(T('连不上本机连接器：${error}', { error: describe(error) }))
  }
  let body
  try {
    body = await response.json()
  } catch {
    throw new Error(T('连接器应答无法解析（HTTP ${status}）', { status: response.status }))
  }
  if (!response.ok || body?.ok === false) {
    const error = new Error(body?.message ?? T('连接器应答 HTTP ${status}', { status: response.status }))
    // Keep the machine code: the panel maps it to Chinese copy and must not
    // parse English messages to tell "used" from "expired".
    error.code = body?.code
    error.status = response.status
    throw error
  }
  return body
}
function needsEnroll(status) {
  if (!status) return false
  if (status.enroll?.needsEnroll !== undefined) return Boolean(status.enroll.needsEnroll)
  return status.enroll?.registered === false
}
/** 状态点与状态词的唯一来源：侧栏入口与标题行共用，不会出现"点上是绿的、文字说断开"。 */
function connectionState(state) {
  if (state.statusError) return { dot: 'error', text: T('状态未知') }
  if (!state.status) return { dot: 'ongoing', text: T('正在读取状态…') }
  if (needsEnroll(state.status)) return { dot: 'error', text: T('此电脑尚未登记') }
  if (state.status.enabled === false) return { dot: 'idle', text: T('连接器已停用') }
  if (state.status.connected) return { dot: 'done', text: T('已连接') }
  return { dot: 'warning', text: T('未连接，正在重新连接') }
}
/** 手机报上来的版本：`hello` 存的是 `{name,version,build,label}`，直接插值会渲染成 [object Object]。 */
function clientLabel(client) {
  if (!client) return null
  if (typeof client === 'string') return client
  return client.label ?? [client.name, client.version].filter(Boolean).join(' ') ?? null
}
/** 构建号按段比较；任一段不是数字按 0 处理，读不出就不提示。 */
function isOlderBuild(current, minimum) {
  if (typeof current !== 'string' || typeof minimum !== 'string' || !current || !minimum) return false
  const left = current.split('.').map((part) => Number(part) || 0)
  const right = minimum.split('.').map((part) => Number(part) || 0)
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const a = left[index] ?? 0
    const b = right[index] ?? 0
    if (a !== b) return a < b
  }
  return false
}
/** 在线/总数分开说：`deviceCount` 把"连着但已离线"的记录也算进去了。 */
function deviceSummary(devices) {
  const list = Array.isArray(devices) ? devices : []
  if (list.length === 0) return T('暂无已配对设备')
  const online = list.filter((device) => device.offlineSince === null || device.offlineSince === undefined).length
  return online === list.length
      ? T('${online} 台在线', { online })
      : T('${online} 台在线，共 ${total} 台', { online, total: list.length })
}
/** 全量已配对设备 + /status 的在线标记；离线设备也要有行。 */
function pairedRows(state) {
  // 全量列表是行集合的所有者；/status 只补在线标记与运行时元数据。
  // 反过来把 status 独有项也拼进来，会把已撤销但本地 router 还留着的记录
  // 重新显示出来（计数与行数再次不一致）。
  const roster = Array.isArray(state.pairedDevices) ? state.pairedDevices : null
  const base = roster ?? (Array.isArray(state.status?.devices) ? state.status.devices : [])
  const rows = new Map()
  for (const device of base) {
    if (device?.deviceId) rows.set(device.deviceId, { ...device })
  }
  const statusDevices = Array.isArray(state.status?.devices) ? state.status.devices : []
  for (const device of statusDevices) {
    const existing = rows.get(device.deviceId)
    if (!existing) continue
    rows.set(device.deviceId, { ...existing, ...device })
  }
  const online = new Set(statusDevices
    .filter((device) => device.offlineSince === null || device.offlineSince === undefined)
    .map((device) => device.deviceId))
  return [...rows.values()].map((device) => ({ ...device, online: online.has(device.deviceId) }))
}
function pairedTotal(state) {
  if (typeof state.pairedCount === 'number') return state.pairedCount
  if (Array.isArray(state.pairedDevices)) return state.pairedDevices.length
  return Array.isArray(state.status?.devices) ? state.status.devices.length : 0
}
function deviceSummaryOf(state) {
  const total = pairedTotal(state)
  if (total === 0) return T('暂无已配对设备')
  const online = pairedRows(state).filter((device) => device.online).length
  return online === total
      ? T('${total} 台在线', { total })
      : T('${online} 台在线，共 ${total} 台已配对', { online, total })
}
function clockText(expiresAt) {
  const date = new Date(Number(expiresAt))
  const pad = (value) => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}
function remainingText(ms) {
  const total = Math.max(0, Math.floor(Number(ms) / 1000))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
/** 面板的可变状态：一个插件实例一份。 */
function createPanel() {
  return {
    store: createStore({
      open: false,
      status: null,
      statusError: null,
      code: null,
      codeError: null,
      busy: false,
      copied: false,
      showError: false,
      now: Date.now(),
      // 登记表单只属于本次界面：草稿不落 localStorage，提交成功后清空。
      enrolling: false,
      enrollDraft: { relay: '', relayTouched: false },
      enrollError: null,
      pairedDevices: null,
      pairedMax: null,
      pairedCount: null,
      pairedError: null,
      pairedBusy: false,
      revokeTarget: null,
      revoking: false,
      revokeError: null,
      guideOpen: false,
      update: updateBase(),
      // 界面语言：由宿主 locale 决定，宿主切换时写入这份快照以推动重渲染。
      locale: LOCALE,
    }),
    disposed: false,
    style: null,
    idleTimer: null,
    tickTimer: null,
    copiedTimer: null,
    lastStatusAt: 0,
  }
}

function updateBase() {
  return {
    phase: 'idle',
    currentVersion: null,
    targetVersion: null,
    registry: null,
    requestId: null,
    step: null,
    steps: [],
    message: null,
  }
}

/** 面板自己就是被更新的插件：运行状态与结果保存在 localStorage，供新实例读取。 */
function readStoredUpdate() {
  try {
    const raw = globalThis.localStorage?.getItem?.(UPDATE_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function writeStoredUpdate(value) {
  try {
    if (value === null) globalThis.localStorage?.removeItem?.(UPDATE_STORAGE_KEY)
    else globalThis.localStorage?.setItem?.(UPDATE_STORAGE_KEY, JSON.stringify(value))
  } catch {
    /* 浏览器拒绝存储时仍以本次内存状态为准 */
  }
}

function updateStepLabel(step) {
  switch (step) {
    case 'checking': return T('检查')
    case 'removing': return T('移除旧版本')
    case 'installing': return T('安装新版本')
    case 'restoring': return T('恢复旧版本')
    default: return ''
  }
}

function notUpdatableReason(bundle) {
  const source = typeof bundle?.source === 'string' ? bundle.source : ''
  if (bundle?.update === 'git') return T('当前为 Git 安装，请在插件页更新。')
  if (source.startsWith('link:')) return T('当前为本地链接安装，不能通过面板更新。')
  if (source.startsWith('file:')) return T('当前为本地文件安装，不能通过面板更新。')
  return T('当前安装方式不支持面板内更新。')
}

/** 面板打开且插件管理器可用时，每个实例只自动检查一次；之后由用户点「检查更新」。 */
function maybeCheckUpdate(panel) {
  if (!panel.pluginManager) return
  if (panel.store.get().update?.phase !== 'idle') return
  void checkForUpdates(panel)
}

async function checkForUpdates(panel) {
  const manager = panel.pluginManager
  if (!manager) return
  const before = panel.store.get().update
  if (before?.phase === 'checking' || before?.phase === 'updating') return
  writeStoredUpdate(null)
  panel.store.set({
    update: { ...updateBase(), phase: 'checking', currentVersion: before?.currentVersion ?? null },
  })
  try {
    const bundles = await manager.listBundles({ names: [PACKAGE_NAME] })
    if (!bundles?.ok) throw new Error(bundles?.error?.message ?? T('无法检查更新：${message}', { message: '' }))
    const list = Array.isArray(bundles.value) ? bundles.value : []
    const own = list.find((item) => item?.name === PACKAGE_NAME)
    if (!own) {
      panel.store.set({
        update: { ...updateBase(), phase: 'error', message: T('找不到连接器插件记录。') },
      })
      return
    }
    const currentVersion = typeof own.version === 'string' && own.version ? own.version : undefined
    if (own.update !== 'registry') {
      panel.store.set({
        update: { ...updateBase(), phase: 'unsupported', currentVersion, message: notUpdatableReason(own) },
      })
      return
    }
    const answer = await manager.listVersions(PACKAGE_NAME, {})
    if (!answer?.ok) throw new Error(answer?.error?.message ?? T('无法检查更新：${message}', { message: '' }))
    const versionList = answer.value
    if (versionList?.status !== 'listed') {
      const problem = versionList?.problem
      const message = problem === 'not-updatable'
        ? T('当前安装方式不支持面板内更新。')
        : T('无法检查更新：${message}', { message: versionList?.reason ?? '' })
      panel.store.set({
        update: {
          ...updateBase(),
          phase: problem === 'not-updatable' ? 'unsupported' : 'error',
          currentVersion: currentVersion ?? versionList?.installed ?? null,
          message,
        },
      })
      return
    }
    const candidate = Array.isArray(versionList.versions)
      ? versionList.versions.find((version) => version?.bundle === true
        && version.incompatible === undefined
        && version.deprecated === undefined
        && version.prerelease !== true)
      : undefined
    if (candidate) {
      panel.store.set({
        update: {
          ...updateBase(),
          phase: 'available',
          currentVersion: versionList.installed ?? currentVersion ?? null,
          targetVersion: candidate.version,
          registry: versionList.registry ?? null,
        },
      })
    } else {
      panel.store.set({
        update: {
          ...updateBase(),
          phase: 'current',
          currentVersion: versionList.installed ?? currentVersion ?? null,
        },
      })
    }
  } catch (error) {
    panel.store.set({
      update: {
        ...updateBase(),
        phase: 'error',
        message: T('无法检查更新：${message}', { message: describe(error) }),
      },
    })
  }
}

async function runUpdate(panel) {
  const manager = panel.pluginManager
  const state = panel.store.get().update
  if (!manager || state?.phase !== 'available' || !state.targetVersion) return
  const from = state.currentVersion ?? ''
  const to = state.targetVersion
  const requestId = `ml-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  writeStoredUpdate({ phase: 'running', from, to, requestId, startedAt: Date.now() })
  panel.store.set({
    update: { ...state, phase: 'updating', requestId, step: null, steps: [], message: null },
  })
  try {
    const answer = await manager.updateBundle(PACKAGE_NAME, to, {
      registry: state.registry ?? null,
      requestId,
    })
    if (!answer?.ok) {
      const message = T('更新失败：${message}', { message: answer?.error?.message ?? '' })
      writeStoredUpdate({ phase: 'done', ok: false, from, to, message })
      panel.store.set({
        update: { ...updateBase(), phase: 'error', currentVersion: from, targetVersion: to, message },
      })
      return
    }
    const result = answer.value
    const application = result?.result?.application
    if (application === 'applied') {
      const message = T('更新已完成：${version}', { version: result?.to ?? to })
      writeStoredUpdate({ phase: 'done', ok: true, from, to, message })
      panel.store.set({
        update: { ...updateBase(), phase: 'done', currentVersion: result?.to ?? to, targetVersion: to, message },
      })
    } else if (application === 'restart-required') {
      const message = T('需要重启 DSH 才能生效。')
      writeStoredUpdate({ phase: 'done', ok: false, from, to, message })
      panel.store.set({
        update: { ...updateBase(), phase: 'error', currentVersion: from, targetVersion: to, message },
      })
    } else {
      const reason = result?.result?.error?.message ?? result?.restore?.error?.message ?? ''
      const message = T('更新失败：${message}', { message: reason })
      writeStoredUpdate({ phase: 'done', ok: false, from, to, message })
      panel.store.set({
        update: { ...updateBase(), phase: 'error', currentVersion: from, targetVersion: to, message },
      })
    }
  } catch (error) {
    const message = T('更新失败：${message}', { message: describe(error) })
    writeStoredUpdate({ phase: 'done', ok: false, from, to, message })
    panel.store.set({
      update: { ...updateBase(), phase: 'error', currentVersion: from, targetVersion: to, message },
    })
  }
}

/**
 * 自更新会把旧插件和面板一起卸载；新实例启动后读取落盘的运行态，
 * 用宿主当前的插件版本核对结果，而不是猜。
 */
async function reconcileUpdate(panel) {
  const stored = readStoredUpdate()
  if (!stored || typeof stored !== 'object') return
  if (stored.phase === 'done') {
    panel.store.set({
      update: {
        ...updateBase(),
        phase: stored.ok ? 'done' : 'error',
        currentVersion: stored.from ?? null,
        targetVersion: stored.to ?? null,
        message: stored.message ?? null,
      },
    })
    return
  }
  if (stored.phase !== 'running' || !stored.to) return
  const manager = panel.pluginManager
  if (!manager) return
  let current
  try {
    const bundles = await manager.listBundles({ names: [PACKAGE_NAME] })
    if (bundles?.ok) {
      const list = Array.isArray(bundles.value) ? bundles.value : []
      const own = list.find((item) => item?.name === PACKAGE_NAME)
      current = typeof own?.version === 'string' ? own.version : undefined
    }
  } catch {
    current = undefined
  }
  if (current === stored.to) {
    const message = T('更新已完成：${version}', { version: stored.to })
    writeStoredUpdate({ phase: 'done', ok: true, from: stored.from, to: stored.to, message })
    panel.store.set({
      update: { ...updateBase(), phase: 'done', currentVersion: current, targetVersion: stored.to, message },
    })
  } else if (current && current === stored.from) {
    const message = T('更新未完成，当前仍为 ${version}。', { version: current })
    writeStoredUpdate({ phase: 'done', ok: false, from: stored.from, to: stored.to, message })
    panel.store.set({
      update: { ...updateBase(), phase: 'error', currentVersion: current, targetVersion: stored.to, message },
    })
  } else {
    const message = T('无法确认更新结果，请再次检查。')
    writeStoredUpdate({ phase: 'done', ok: false, from: stored.from, to: stored.to, message })
    panel.store.set({
      update: { ...updateBase(), phase: 'error', currentVersion: current ?? null, targetVersion: stored.to, message },
    })
  }
}

function wireUpdate(panel, ctx) {
  if (typeof ctx.inject !== 'function') return
  try {
    ctx.inject(['remote', 'remote.pluginManager'], (scope) => {
      const remote = scope.remote
      const manager = remote?.pluginManager
      if (!manager || typeof manager.listVersions !== 'function' || typeof manager.updateBundle !== 'function') return
      panel.pluginManager = manager
      panel.remote = remote
      const bindEvents = () => {
        if (typeof remote.$on !== 'function') return undefined
        const off = remote.$on('plugin-manager/update-state', (progress) => {
          const update = panel.store.get().update
          if (!update || update.requestId !== progress?.requestId) return
          const step = progress?.step
          const steps = Array.isArray(update.steps) ? update.steps : []
          panel.store.set({
            update: { ...update, step, steps: steps.includes(step) ? steps : [...steps, step] },
          })
        })
        return () => {
          try {
            if (typeof off === 'function') off()
            else off?.dispose?.()
          } catch {
            /* the scope is already gone */
          }
        }
      }
      try {
        if (typeof scope.effect === 'function') scope.effect(() => bindEvents(), 'mobile-link: update events')
        else bindEvents()
      } catch (error) {
        report(ctx, `更新事件监听没挂上：${describe(error)}`)
      }
      void reconcileUpdate(panel)
      if (panel.store.get().open) maybeCheckUpdate(panel)
    })
  } catch (error) {
    report(ctx, `更新入口没挂上：${describe(error)}`)
  }
}

function updateSection(React, ui, state, controller) {
  const update = state.update
  const children = []
  if (!update || update.phase === 'idle') {
    return null
  }
  children.push(React.createElement('div', {
    className: 'dsh-mobile-link-section-title', key: 'title',
  }, T('版本更新')))
  if (update.currentVersion) {
    children.push(React.createElement('div', { className: 'dsh-mobile-link-note', key: 'current' },
      T('当前版本：${version}', { version: update.currentVersion })))
  }
  if (update.phase === 'checking') {
    children.push(React.createElement('div', { className: 'dsh-mobile-link-note', key: 'checking' },
      T('正在检查更新…')))
  } else if (update.phase === 'available') {
    children.push(React.createElement('div', { className: 'dsh-mobile-link-note', key: 'available' },
      T('发现新版本 ${version}', { version: update.targetVersion })))
    children.push(React.createElement(ui.Button, {
      key: 'update', variant: 'primary', type: 'button', onClick: () => controller.updateNow(),
    }, T('更新到 ${version}', { version: update.targetVersion })))
  } else if (update.phase === 'current') {
    children.push(React.createElement('div', { className: 'dsh-mobile-link-note', key: 'current' },
      T('已是最新版本')))
  } else if (update.phase === 'updating') {
    children.push(React.createElement('div', { className: 'dsh-mobile-link-note', key: 'updating' },
      T('正在更新…')))
    const step = update.step ?? (Array.isArray(update.steps) ? update.steps.at(-1) : null)
    if (step) {
      children.push(React.createElement('div', { className: 'dsh-mobile-link-note', key: 'step' },
        T('更新中：${step}', { step: updateStepLabel(step) })))
    }
  } else {
    children.push(React.createElement('div', {
      className: update.phase === 'error'
        ? 'dsh-mobile-link-note dsh-mobile-link-error'
        : 'dsh-mobile-link-note',
      key: 'status',
    }, update.message ?? (update.phase === 'unsupported'
      ? T('当前安装方式不支持面板内更新。')
      : T('无法确认更新结果，请再次检查。'))))
  }
  if (update.phase !== 'checking' && update.phase !== 'updating'
      && update.phase !== 'available' && update.phase !== 'unsupported') {
    children.push(React.createElement(ui.Button, {
      key: 'check', variant: 'outline', type: 'button', onClick: () => controller.checkUpdate(),
    }, T('检查更新')))
  }
  return React.createElement('div', { className: 'dsh-mobile-link-section' }, children)
}

async function loadStatus(panel) {
  try {
    const status = await requestJson(STATUS_ROUTE, { method: 'GET' })
    if (panel.disposed) return undefined
    panel.store.set({ status, statusError: null })
    return status
  } catch (error) {
    if (panel.disposed) return undefined
    panel.store.set({ statusError: describe(error) })
    return undefined
  }
}
/**
 * 读中转上的全部已配对设备（含离线）。/status 里的 devices 只含当前接上的，
 * 单看它会把离线设备藏起来，导致“已配对 2/8”却只列出一台。二者在这里合并：
 * 全量列表决定行与配额，/status 决定在线标记。
 */
async function loadPairedDevices(panel) {
  if (panel.disposed) return
  const status = panel.store.get().status
  if (!status || needsEnroll(status)) {
    panel.store.set({ pairedDevices: null, pairedCount: null, pairedMax: null, pairedError: null })
    return
  }
  panel.store.set({ pairedBusy: true })
  try {
    const body = await requestJson(DEVICES_ROUTE, { method: 'GET' })
    if (panel.disposed) return
    panel.store.set({
      pairedDevices: Array.isArray(body.devices) ? body.devices : [],
      pairedCount: body.pairedDevices ?? null,
      pairedMax: body.maxPairedDevices ?? null,
      pairedError: null,
      pairedBusy: false,
    })
  } catch (error) {
    if (panel.disposed) return
    panel.store.set({
      pairedError: T('无法读取全部已配对设备。'),
      pairedBusy: false,
    })
  }
}

/**
 * 取一张码。
 *
 * 032 起默认是**持久码**：它一直有效，直到用户点「重新生成」。所以这里有两个与旧实现
 * 相反的行为，都是有意的：
 *
 * * **复用已有的那张**——旧实现每次"换一张"，因为一次性码用过就废；持久码换掉等于
 *   把用户刚发给别人的那张悄悄作废。
 * * **不再因为"配过一台"就自动换码**——同一张码本来就是要给多台设备用的。
 */
async function refreshCode(panel, { regenerate = false } = {}) {
  if (panel.disposed || panel.store.get().busy) return
  if (needsEnroll(panel.store.get().status)) {
    panel.store.set({ code: null, codeError: null })
    return
  }
  // 登记成功 ≠ 已连接：链路还没起来时去取码只会失败，界面应该显示
  // "正在连接中转"，而不是把一次连接等待误报成取码失败。
  if (panel.store.get().status?.connected !== true) {
    panel.store.set({ code: null, codeError: null })
    return
  }
  // 只有**持久码**才复用：限时码到期就得重新取一张（老行为），否则屏幕上会留一张死码。
  if (!regenerate && panel.store.get().code?.persistent) return
  panel.store.set({ busy: true, codeError: null })
  try {
    // 两条意图分得很清楚：
    // * `regenerate`：用户点「重新生成」→ 让中转**作废旧码**再铸一张（新端点）。
    // * 其余（首次取码、限时码到期续期）→ 走原来的取码端点。老中转没有 regenerate，
    //   续期这条路必须留在老端点上，否则连着老中转的连接器会在这里失败。
    const body = await requestJson(regenerate ? REGENERATE_ROUTE : PAIR_ROUTE, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    })
    if (panel.disposed) return
    panel.store.set({
      code: {
        code: body.code,
        qrPayload: body.qrPayload,
        svg: body.svg,
        // 持久码没有 expiresAt：界面上不再有倒计时（见 codeSection）。
        expiresAt: body.expiresAt == null ? null : Number(body.expiresAt),
        ttlMs: Number(body.ttlMs) || null,
        persistent: body.persistent === true || body.expiresAt == null,
        maxPairedDevices: Number(body.maxPairedDevices ?? 0) || null,
        pairedDevices: Number(body.pairedDevices ?? 0),
        revoked: Number(body.revoked ?? 0),
      },
      codeError: null,
    })
  } catch (error) {
    if (panel.disposed) return
    // 码撤掉而不是留着：一张取不到的码继续摆在屏幕上，就是在骗人去扫。
    panel.store.set({ code: null, codeError: describe(error) })
  } finally {
    if (!panel.disposed) panel.store.set({ busy: false })
  }
}
/** 每秒一拍：倒计时、状态轮询、以及"这张码该换了"。 */
function tick(panel) {
  if (panel.disposed || !panel.store.get().open) return
  const now = Date.now()
  panel.store.set({ now })
  if (now - panel.lastStatusAt >= OPEN_POLL_MS) {
    panel.lastStatusAt = now
    void loadStatus(panel)
  }
  if (now - (panel.lastPairedAt ?? 0) >= PAIRED_POLL_MS
      && !panel.store.get().pairedBusy
      && panel.store.get().status
      && !needsEnroll(panel.store.get().status)) {
    panel.lastPairedAt = now
    void loadPairedDevices(panel)
  }
  // 持久码不因时间换码（032）：只有用户点「重新生成」才换。限时码（老中转/老调用方）
  // 仍然按原来的规则在快过期时换一张，免得把一张马上就要失效的码摆在屏幕上。
  const state = panel.store.get()
  const code = state.code
  if (code && !code.persistent && code.expiresAt != null && code.expiresAt - now <= CODE_FLOOR_MS) {
    void refreshCode(panel)
  }
  // 连接恢复/登记完成后自动补一张码；取码失败后不自动重试（会把中转打爆，
  // 也让"重试"按钮失去意义），由用户点按钮重试。
  if (state.status?.connected === true && !needsEnroll(state.status)
      && !state.code && !state.codeError && !state.busy) {
    void refreshCode(panel)
  }
}
function openPanel(panel) {
  if (panel.disposed) return
  // 自愈：样式若在某次热更里被带走（见 ensureStyle 的头注），打开面板时补回来。
  if (!panel.style?.node?.isConnected) panel.style = ensureStyle()
  panel.store.set({ open: true, now: Date.now(), copied: false })
  panel.lastStatusAt = Date.now()
  maybeCheckUpdate(panel)
  void loadStatus(panel).then((status) => {
    if (!panel.disposed && status?.connected === true && !needsEnroll(status)) {
      void refreshCode(panel)
      void loadPairedDevices(panel)
    }
  })
}
function closePanel(panel) {
  if (panel.disposed) return
  // 032：**不丢码**。持久码要一直有效，关掉面板再打开必须还是同一张——否则用户刚发给
  // 别人的码就被这次开关悄悄换掉了（旧实现丢码是对的，因为那时码是一次性的）。
  panel.store.set({ open: false, codeError: null, copied: false })
}
function disposePanel(panel) {
  panel.disposed = true
  if (panel.idleTimer) clearInterval(panel.idleTimer)
  if (panel.tickTimer) clearInterval(panel.tickTimer)
  if (panel.copiedTimer) clearTimeout(panel.copiedTimer)
  panel.idleTimer = null
  panel.tickTimer = null
  panel.copiedTimer = null
  releaseStyle(panel.style)
  panel.style = null
}
/** 插件启用时建立的页面资源；返回退场时用的清理函数。 */
function startPanel(panel) {
  panel.style = ensureStyle()
  panel.store.set({ now: Date.now() })
  void loadStatus(panel)
  panel.idleTimer = setInterval(() => {
    if (panel.disposed || panel.store.get().open) return
    void loadStatus(panel)
  }, IDLE_POLL_MS)
  panel.tickTimer = setInterval(() => tick(panel), 1000)
  return () => disposePanel(panel)
}
/** 复制配对码：选中态两秒后自己退回去。 */
function copyCode(panel) {
  const code = panel.store.get().code
  if (!code) return
  const done = () => {
    panel.store.set({ copied: true })
    if (panel.copiedTimer) clearTimeout(panel.copiedTimer)
    panel.copiedTimer = setTimeout(() => {
      if (!panel.disposed) panel.store.set({ copied: false })
    }, COPIED_MS)
  }
  try {
    void navigator.clipboard?.writeText(code.code).then(done, done)
  } catch {
    done()
  }
}
/** 服务端的机器码 → 面板文案；原始 message 留在 details 里给排障。 */
function enrollTexts() {
  return {
    'enroll/bad-request': T('请输入中转地址。'),
    'enroll/invalid-relay': T('中转地址无效。'),
    'enroll/placeholder-relay': T('请输入有效的中转地址。'),
    'enroll/rate-limited': T('尝试次数过多，请稍后重试。'),
    'enroll/unreachable': T('无法连接中转服务器，请检查地址与网络。'),
    'enroll/timeout': T('中转服务器未响应，请稍后重试。'),
    'enroll/bad-response': T('中转服务器返回了无法识别的响应。'),
    'enroll/already-registered': T('此电脑已登记。'),
    'enroll/disabled': T('连接器已停用。'),
    'enroll/unavailable': T('连接器正在停止，请稍后重试。'),
    'enroll/state-write': T('登记信息未能保存到此电脑，请检查磁盘权限。'),
    'enroll/relay-error': T('中转服务器登记失败，请稍后重试。'),
    'enroll/internal': T('连接器内部错误，请稍后重试。'),
  }
}
function enrollMessage(error) {
  // 按调用时的语言现算：模块加载时定死会让宿主切换语言后错误提示停在旧语言。
  return enrollTexts()[error?.code] ?? describe(error) ?? T('登记失败，请重试。')
}
function revokeMessage(error) {
  const code = error?.code
  if (code === 'request/unknown-device') return T('设备不存在或已被撤销。')
  if (code === 'auth/agent-mismatch') return T('这台设备不属于此电脑。')
  return T('撤销失败，请稍后重试。')
}
/** 表单字段只改草稿；不在这里写“是否已登记”之类的业务状态。 */
function setEnrollField(panel, field, value) {
  if (panel.disposed) return
  if (field !== 'relay') return
  const draft = { ...panel.store.get().enrollDraft, [field]: String(value ?? '') }
  draft.relayTouched = true
  panel.store.set({ enrollDraft: draft, enrollError: null })
}
/**
 * 提交登记。
 *
 * 开放登记：只提交中转地址；电脑名称由连接器自动获取。成功时先乐观地切到
 * “已登记 / 正在连接”，随后用 `/status` 覆盖。
 */
async function submitEnroll(panel) {
  if (panel.disposed || panel.store.get().enrolling) return
  const state = panel.store.get()
  const status = state.status
  const draft = state.enrollDraft
  const locked = Boolean(status?.enroll?.relayLocked)
  const relayUrl = (locked
    ? status?.enroll?.relayPrefill
    : (draft.relayTouched ? draft.relay : status?.enroll?.relayPrefill) || '').trim()
  if (!relayUrl) {
    panel.store.set({
      enrollError: { code: 'enroll/bad-request', message: T('请输入中转地址。') },
    })
    return
  }

  panel.store.set({ enrolling: true, enrollError: null })
  try {
    const body = await requestJson(ENROLL_ROUTE, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ relayUrl }),
    })
    if (panel.disposed) return
    const previous = panel.store.get().status ?? {}
    const enroll = previous.enroll ?? {}
    panel.store.set({
      enrolling: false,
      enrollDraft: { relay: '', relayTouched: false },
      enrollError: null,
      status: {
        ...previous,
        state: previous.connected ? previous.state : 'connecting',
        connected: previous.connected === true,
        relayUrl: body.relayUrl ?? previous.relayUrl,
        agentId: body.agentId ?? previous.agentId,
        agentName: body.agentName ?? previous.agentName,
        enroll: {
          ...enroll,
          registered: true,
          needsEnroll: false,
          relayUrl: body.relayUrl ?? enroll.relayUrl ?? null,
          hint: null,
          command: null,
        },
      },
      statusError: null,
    })
    const next = await loadStatus(panel)
    if (!panel.disposed && next?.connected === true && !needsEnroll(next)) {
      void refreshCode(panel)
      void loadPairedDevices(panel)
    }
  } catch (error) {
    if (panel.disposed) return
    panel.store.set({
      enrolling: false,
      enrollError: {
        code: error?.code ?? 'enroll/internal',
        message: enrollMessage(error),
        detail: describe(error),
      },
    })
  }
}

/** 打开撤销确认：只记录目标，不发送请求。 */
function requestRevoke(panel, device) {
  if (panel.disposed || !device?.deviceId) return
  panel.store.set({ revokeTarget: device, revokeError: null, guideOpen: false })
}
function cancelRevoke(panel) {
  if (panel.disposed || panel.store.get().revoking) return
  panel.store.set({ revokeTarget: null, revokeError: null })
}
/** 确认后才调用宿主路由；成功后刷新状态，失败留在确认窗口里。 */
async function confirmRevoke(panel) {
  const target = panel.store.get().revokeTarget
  if (panel.disposed || !target || panel.store.get().revoking) return
  panel.store.set({ revoking: true, revokeError: null })
  try {
    await requestJson(REVOKE_ROUTE, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceId: target.deviceId }),
    })
    if (panel.disposed) return
    panel.store.set({ revoking: false, revokeTarget: null, revokeError: null })
    await loadStatus(panel)
    await loadPairedDevices(panel)
  } catch (error) {
    if (panel.disposed) return
    panel.store.set({
      revoking: false,
      revokeError: { message: revokeMessage(error), detail: describe(error) },
    })
  }
}
function openGuide(panel) {
  if (panel.disposed) return
  panel.store.set({ guideOpen: true, revokeTarget: null, revokeError: null })
}
function closeGuide(panel) {
  if (panel.disposed) return
  panel.store.set({ guideOpen: false })
}

/**
 * 控制器：视图只读它的 store、只调它的动作。
 *
 * 032 起"码什么时候换"只有一处：用户点「重新生成」（`refreshCode({regenerate:true})`）。
 * 以前还有一条"配过一台就自动换一张"的规则，持久码下那条是错的——同一张码本来就
 * 要配多台设备。
 */
function createController() {
  const panel = createPanel()
  return {
    store: panel.store,
    open: () => openPanel(panel),
    close: () => closePanel(panel),
    refreshCode: (options) => refreshCode(panel, options),
    copy: () => copyCode(panel),
    toggleError: () => panel.store.set({ showError: !panel.store.get().showError }),
    enroll: () => submitEnroll(panel),
    setEnrollField: (field, value) => setEnrollField(panel, field, value),
    reloadStatus: () => { void loadStatus(panel).then(() => loadPairedDevices(panel)) },
    requestRevoke: (device) => requestRevoke(panel, device),
    cancelRevoke: () => cancelRevoke(panel),
    confirmRevoke: () => { void confirmRevoke(panel) },
    openGuide: () => openGuide(panel),
    closeGuide: () => closeGuide(panel),
    bindUpdate: (ctx) => wireUpdate(panel, ctx),
    checkUpdate: () => { void checkForUpdates(panel) },
    updateNow: () => { void runUpdate(panel) },
    start: () => startPanel(panel),
  }
}

// ── 视图（官方原子组件拼装） ───────────────────────────────────────────────

function makeEntry(React, controller, ui) {
  return function MobileLinkEntry() {
    const state = useStore(React, controller.store)
    const conn = connectionState(state)
    return React.createElement(ui.Button, {
      variant: 'ghost', type: 'button', id: ENTRY_ID, className: 'dsh-mobile-link-entry',
      title: `${panelTitle()}（${conn.text}）`, 'aria-label': `${panelLabel()}：${conn.text}`,
      onClick: () => controller.open(),
    }, React.createElement(ui.StateDot, { state: conn.dot }),
    React.createElement('span', { className: 'dsh-mobile-link-entry-label' }, panelLabel()))
  }
}
function row(React, key, value, mono = false) {
  return React.createElement('div', { className: 'dsh-mobile-link-kv', key },
    React.createElement('span', { className: 'dsh-mobile-link-k' }, key),
    React.createElement('span', {
      className: mono ? 'dsh-mobile-link-v dsh-mobile-link-mono' : 'dsh-mobile-link-v',
    }, value))
}
/** 标题行 + 连接事实。 */
function statusSection(React, ui, state) {
  const conn = connectionState(state)
  return React.createElement('div', { className: 'dsh-mobile-link-section' },
    React.createElement('div', { className: 'dsh-mobile-link-status' },
      React.createElement(ui.StateDot, { state: conn.dot }),
      React.createElement('span', null, conn.text)),
    state.statusError ? React.createElement('div', { className: 'dsh-mobile-link-note dsh-mobile-link-error' },
      T('无法读取连接状态。')) : null,
    state.status && !needsEnroll(state.status)
      ? row(React, T('中转服务器'), state.status.relayUrl ?? '—', true)
      : null,
    state.status && !needsEnroll(state.status)
      ? row(React, T('设备'), deviceSummaryOf(state))
      : null)
}
/** 官方 Input 在旧宿主可能不存在；没有就用原生 input，表单不会因此消失。 */
function enrollInput(React, ui, props) {
  const official = ui?.Input != null
  const Input = official ? ui.Input : 'input'
  const { className, ...rest } = props
  return React.createElement(Input, official
    ? rest
    : { className: ['dsh-mobile-link-input', className].filter(Boolean).join(' '), ...rest })
}
function enrollField(React, id, labelText, children) {
  return React.createElement('div', { className: 'dsh-mobile-link-field', key: id },
    React.createElement('label', { className: 'dsh-mobile-link-label', htmlFor: id }, labelText),
    children)
}
/** 旧宿主没有面板登记能力时，退回命令行提示。 */
function enrollCommandSection(React, status) {
  return React.createElement('div', { className: 'dsh-mobile-link-section' },
    React.createElement('div', { className: 'dsh-mobile-link-note' },
      T('此电脑尚未登记。请使用命令行完成登记：')),
    React.createElement('div', { className: 'dsh-mobile-link-mono dsh-mobile-link-v', style: { textAlign: 'left' } },
      status?.enroll?.command ?? T('dsh-mobile-link enroll --relay <中转地址>')))
}
/**
 * 未登记：开放登记。只提交中转地址；电脑名称由连接器自动获取。
 * 旧宿主没有 `enroll.panel` 时继续显示命令，作为半升级回退。
 */
function enrollSection(React, controller, ui, state) {
  const status = state.status
  if (status?.enroll?.panel !== true) return enrollCommandSection(React, status)
  if (status.enabled === false) {
    return React.createElement('div', { className: 'dsh-mobile-link-section' },
      React.createElement('div', { className: 'dsh-mobile-link-note' },
        T('连接器已停用。请在插件配置中启用后重试。')))
  }
  const enroll = status.enroll
  const locked = Boolean(enroll.relayLocked)
  const prefill = typeof enroll.relayPrefill === 'string' ? enroll.relayPrefill : ''
  const draft = state.enrollDraft ?? { relay: '', relayTouched: false }
  const relayValue = locked ? prefill : (draft.relayTouched ? draft.relay : prefill)
  const submitting = Boolean(state.enrolling)
  const error = state.enrollError
  const setField = (field) => (event) => controller.setEnrollField(field, event?.target?.value ?? '')
  const submitOnEnter = (event) => {
    if (event?.key !== 'Enter') return
    event.preventDefault?.()
    if (!submitting) controller.enroll()
  }
  const command = enroll.command ?? T('dsh-mobile-link enroll --relay <中转地址>')

  return React.createElement('div', { className: 'dsh-mobile-link-form' },
    React.createElement('div', { className: 'dsh-mobile-link-note', key: 'intro' },
      T('登记此电脑以连接中转服务器。')),
    enrollField(React, 'mobile-link-relay', T('中转地址'),
      enrollInput(React, ui, {
        id: 'mobile-link-relay', type: 'text', inputMode: 'url', value: relayValue,
        placeholder: T('wss://<中转地址>/dsh-link'), readOnly: locked, disabled: submitting,
        autoComplete: 'off', spellCheck: false,
        onChange: setField('relay'), onKeyDown: submitOnEnter,
      })),
    React.createElement('div', { className: 'dsh-mobile-link-note', key: 'relay-hint' },
      locked ? T('由配置指定，不可修改。') : T('已预填，可修改。')),
    error ? React.createElement('div', {
      className: 'dsh-mobile-link-error-inline', role: 'alert', key: 'error',
      title: error.detail ?? undefined,
    }, error.message) : null,
    React.createElement(ui.Button, {
      key: 'submit', variant: 'primary', type: 'button', disabled: submitting,
      onClick: () => controller.enroll(),
    }, submitting ? T('正在登记…') : (error ? T('重试') : T('登记'))),
    React.createElement('div', { className: 'dsh-mobile-link-note', key: 'footnote' },
      T('登记后将自动连接。')),
    React.createElement('details', { className: 'dsh-mobile-link-cmd', key: 'cli' },
      React.createElement('summary', null, T('命令行登记（适用于无界面环境）')),
      React.createElement('div', { className: 'dsh-mobile-link-mono' }, command)))
}
function githubSection(React) {
  return React.createElement('div', { className: 'dsh-mobile-link-github', key: 'github' },
    React.createElement('div', { className: 'dsh-mobile-link-github-line' },
      React.createElement('span', { className: 'dsh-mobile-link-k' }, T('GitHub 仓库')),
      React.createElement('a', { href: GITHUB_URL, target: '_blank', rel: 'noreferrer' },
        'github.com/jayantTang/DSH_Mobile')),
    React.createElement('div', { className: 'dsh-mobile-link-welcome' },
      T('欢迎在 GitHub 上为项目加星标。')))
}
function iosLinkSection(React, controller) {
  return React.createElement('div', { className: 'dsh-mobile-link-ioslink', key: 'ios-link' },
    React.createElement('span', null, T('尚未安装 iOS App？')),
    React.createElement('a', {
      href: '#', onClick: (event) => { event?.preventDefault?.(); controller.openGuide() },
    }, T('查看安装方式')))
}
/**
 * 二维码卡。默认是持久码，所以写“长期有效直到重新生成”，不再有倒计时；
 * 限时码（老中转/显式请求）仍然显示剩余时间。
 */
function codeSection(React, controller, ui, state) {
  const code = state.code
  const connecting = !code && !state.codeError && state.status?.connected !== true
  const main = []
  if (code) {
    main.push(React.createElement('div', { className: 'dsh-mobile-link-code', key: 'code' }, code.code))
    if (code.persistent || code.expiresAt == null) {
      main.push(React.createElement('div', { className: 'dsh-mobile-link-count', key: 'count' },
        React.createElement('span', null, T('长期有效直到重新生成')),
        code.maxPairedDevices
          ? React.createElement('span', { className: 'dsh-mobile-link-count-tag' },
            T('（已配对 ${paired}/${max}）', {
              paired: state.pairedCount ?? (Array.isArray(state.pairedDevices)
                ? state.pairedDevices.length : (code.pairedDevices ?? 0)),
              max: code.maxPairedDevices,
            }))
          : null))
    } else {
      const remaining = Math.max(0, code.expiresAt - state.now)
      const percent = Math.max(0, Math.min(100, (remaining / (code.ttlMs || CODE_TTL_MS)) * 100))
      main.push(React.createElement('div', { className: 'dsh-mobile-link-count', key: 'count' },
        React.createElement('div', { className: 'dsh-mobile-link-bar' }, React.createElement('i', { style: { width: `${percent.toFixed(1)}%` } })),
        React.createElement('span', null, T('有效期至 ${hasta}（剩余 ${resto}）', { hasta: clockText(code.expiresAt), resto: remainingText(remaining) }))))
    }
  } else if (state.codeError) {
    main.push(React.createElement('div', { className: 'dsh-mobile-link-note dsh-mobile-link-error', key: 'err' }, state.codeError))
  } else if (connecting) {
    main.push(React.createElement('div', { className: 'dsh-mobile-link-note', key: 'connecting' },
      state.enrolling ? T('正在登记…') : T('正在连接…')))
  } else {
    main.push(React.createElement('div', { className: 'dsh-mobile-link-note', key: 'loading' },
      state.busy ? T('正在获取…') : T('暂无配对码。')))
  }
  const buttons = connecting ? [] : [React.createElement(ui.Button, {
    key: 'swap', variant: 'primary', type: 'button', disabled: Boolean(state.busy),
    onClick: () => void controller.refreshCode({ regenerate: Boolean(state.code) }),
  }, state.busy ? T('正在获取…')
    : (state.codeError ? T('重试') : (state.code ? T('重新生成') : T('获取配对码'))))]
  if (code) {
    buttons.push(React.createElement(ui.Button, {
      key: 'copy', variant: 'outline', type: 'button', onClick: () => controller.copy(),
    }, state.copied ? T('已复制') : T('复制配对码')))
  }
  if (buttons.length > 0) {
    main.push(React.createElement('div', { className: 'dsh-mobile-link-actions', key: 'actions' }, buttons))
  }
  const children = []
  if (code) {
    children.push(React.createElement('img', {
      key: 'qr', className: 'dsh-mobile-link-qr', alt: T('配对二维码'),
      src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(String(code.svg))}`,
    }))
  }
  children.push(React.createElement('div', { className: 'dsh-mobile-link-card-main', key: 'main' }, main))
  return React.createElement('div', { className: 'dsh-mobile-link-card' }, children)
}
function deviceRow(React, ui, device, online, controller, minClientBuild) {
  const meta = [device.model, clientLabel(device.client)].filter(Boolean).join(' · ')
  const appNeedsUpdate = isOlderBuild(device.client?.build, minClientBuild)
  return React.createElement('div', { className: 'dsh-mobile-link-device', key: device.deviceId ?? device.name },
    React.createElement(ui.StateDot, { state: online ? 'done' : 'idle' }),
    React.createElement('div', { style: { minWidth: 0 } },
      React.createElement('div', { className: 'dsh-mobile-link-device-line' },
        React.createElement('div', { className: 'dsh-mobile-link-device-name' }, device.name ?? T('未命名设备')),
        React.createElement(ui.Tag, { tone: online ? 'success' : 'quiet', className: 'dsh-mobile-link-tag' },
          online ? T('在线') : T('离线'))),
      meta ? React.createElement('div', { className: 'dsh-mobile-link-device-meta' }, meta) : null,
      appNeedsUpdate
        ? React.createElement('div', { className: 'dsh-mobile-link-device-meta dsh-mobile-link-error' },
          T('手机 App 需更新到 ${version}', { version: minClientBuild }))
        : null),
    React.createElement('button', {
      type: 'button', className: 'dsh-mobile-link-revoke',
      onClick: () => controller.requestRevoke(device),
    }, T('撤销')))
}
function devicesSection(React, ui, state, controller) {
  const devices = pairedRows(state)
  const minClientBuild = state.status?.minClientBuild
  const rows = devices.length === 0
    ? [React.createElement('div', { className: 'dsh-mobile-link-note', key: 'none' }, T('暂无已配对设备。'))]
    : devices.map((device) => deviceRow(React, ui, device, device.online, controller, minClientBuild))
  return React.createElement('div', { className: 'dsh-mobile-link-section' },
    React.createElement('div', { className: 'dsh-mobile-link-section-title' }, T('已配对设备')),
    React.createElement('div', { className: 'dsh-mobile-link-devices' }, rows),
    state.pairedError
      ? React.createElement('div', { className: 'dsh-mobile-link-note dsh-mobile-link-error' },
        state.pairedError)
      : null)
}
/** 最近一次失败：平时收起来。 */
function errorSection(React, controller, ui, status, open) {
  if (!status?.lastError) return null
  return React.createElement(ui.DisclosureRow, {
    title: T('上次错误'), open: Boolean(open), expandable: true,
    onToggle: () => controller.toggleError(),
  }, React.createElement('div', { className: 'dsh-mobile-link-mono dsh-mobile-link-error' }, status.lastError))
}
/** 撤销确认：浮层叠加在扫码页上，不重复设备列表。 */
function revokeOverlay(React, ui, state, controller) {
  const target = state.revokeTarget
  if (!target) return null
  const name = target.name ?? T('这台设备')
  return React.createElement('div', { className: 'dsh-mobile-link-overlay', key: 'revoke-overlay' },
    React.createElement('div', {
      className: 'dsh-mobile-link-alert', role: 'dialog', 'aria-modal': 'true',
      'aria-label': T('撤销这台设备'),
    },
      React.createElement('div', { className: 'dsh-mobile-link-alert-title' }, T('撤销这台设备？')),
      React.createElement('div', { className: 'dsh-mobile-link-note' },
        T('“${name}”将无法继续连接。需要重新扫码才能再次配对。', { name })),
      state.revokeError ? React.createElement('div', { className: 'dsh-mobile-link-error-inline', role: 'alert' },
        state.revokeError.message) : null,
      React.createElement('div', { className: 'dsh-mobile-link-alert-actions' },
        React.createElement(ui.Button, {
          variant: 'outline', type: 'button', disabled: Boolean(state.revoking),
          onClick: () => controller.cancelRevoke(),
        }, T('取消')),
        React.createElement('button', {
          type: 'button', className: 'dsh-mobile-link-danger', disabled: Boolean(state.revoking),
          onClick: () => controller.confirmRevoke(),
        }, state.revoking ? T('撤销中…') : T('撤销设备')))))
}
/** iOS 安装指引：只给 TestFlight 公开链接。 */
function guideOverlay(React, ui, controller) {
  return React.createElement('div', { className: 'dsh-mobile-link-overlay', key: 'guide-overlay' },
    React.createElement('div', {
      className: 'dsh-mobile-link-guide', role: 'dialog', 'aria-modal': 'true',
      'aria-label': T('安装 DSHM'),
    },
      React.createElement('div', { className: 'dsh-mobile-link-guide-title' }, T('安装 DSHM')),
      React.createElement('div', { className: 'dsh-mobile-link-note' }, T('在 iPhone 或 iPad 上通过 TestFlight 安装。')),
      React.createElement('div', { className: 'dsh-mobile-link-step' },
        React.createElement('span', { className: 'dsh-mobile-link-step-n' }, '1'),
        React.createElement('span', { className: 'dsh-mobile-link-step-t' }, T('从 App Store 安装 TestFlight。'))),
      React.createElement('div', { className: 'dsh-mobile-link-step' },
        React.createElement('span', { className: 'dsh-mobile-link-step-n' }, '2'),
        React.createElement('span', { className: 'dsh-mobile-link-step-t' }, T('打开 TestFlight 邀请链接，安装 DSHM。'))),
      React.createElement('div', { className: 'dsh-mobile-link-step' },
        React.createElement('span', { className: 'dsh-mobile-link-step-n' }, '3'),
        React.createElement('span', { className: 'dsh-mobile-link-step-t' }, T('打开 DSHM，扫描电脑上的配对二维码。'))),
      React.createElement('a', {
        className: 'dsh-mobile-link-testflight', href: TESTFLIGHT_URL, target: '_blank', rel: 'noreferrer',
      }, TESTFLIGHT_URL),
      React.createElement('div', { className: 'dsh-mobile-link-note' }, T('需要 iOS 17、iPadOS 17 或更高版本。')),
      React.createElement(ui.Button, {
        variant: 'primary', type: 'button', onClick: () => controller.closeGuide(),
      }, T('完成'))))
}
function panelBody(React, controller, ui, state) {
  const children = [statusSection(React, ui, state)]
  const update = updateSection(React, ui, state, controller)
  if (update) children.push(update)
  if (!state.status) {
    children.push(React.createElement('div', { className: 'dsh-mobile-link-note', key: 'loading' },
      state.statusError ? T('无法读取连接状态。') : T('正在读取状态…')))
    if (state.statusError) {
      children.push(React.createElement(ui.Button, {
        key: 'retry', variant: 'outline', type: 'button', onClick: () => controller.reloadStatus(),
      }, T('重试')))
    }
    return React.createElement('div', { className: 'dsh-mobile-link-body' }, children)
  }
  if (needsEnroll(state.status)) {
    children.push(enrollSection(React, controller, ui, state))
    return React.createElement('div', { className: 'dsh-mobile-link-body' }, children)
  }
  children.push(codeSection(React, controller, ui, state))
  children.push(githubSection(React))
  children.push(iosLinkSection(React, controller))
  children.push(devicesSection(React, ui, state, controller))
  const error = errorSection(React, controller, ui, state.status, state.showError)
  if (error) children.push(error)
  return React.createElement('div', { className: 'dsh-mobile-link-body' }, children)
}
/**
 * 小窗：官方 Modal 负责遮罩、顶层 Esc 与焦点归位；内容只在打开时渲染。
 * 正文超出窗口高度时在正文区滚动；确认与安装指引放在滚动区之外，不跟着内容走。
 */
function makePanel(React, controller, ui) {
  return function MobileLinkPanel() {
    const state = useStore(React, controller.store)
    return React.createElement(ui.Modal, {
      open: state.open,
      onClose: () => controller.close(),
      title: panelLabel(),
      closeLabel: T('关闭'),
      className: 'dsh-mobile-link-dialog',
      contentClassName: 'dsh-mobile-link-content',
    }, React.createElement('div', { className: 'dsh-mobile-link-shell' },
      panelBody(React, controller, ui, state),
      state.revokeTarget ? revokeOverlay(React, ui, state, controller) : null,
      state.guideOpen ? guideOverlay(React, ui, controller) : null))
  }
}

/**
 * 原 send-image 插件的客户端半边（窗口内截图入口 + send_image 图片卡片）。
 * 合并进连接器时保留原槽位、快捷键与样式 id；所有注册各自失败降级，不拖垮移动端连接面板。
 */
function installSendImageClient(ctx, React, primitives, ui) {
  /** 文档相对路径：宿主把插件路由挂在同一个源上。 */
  const ROUTE = 'send-image/screenshot'

  /**
   * 默认快捷键：`⌥⌘S`（macOS）/ `Alt+Ctrl+S`（Windows），四个档案统一。
   *
   * 取值是**机械验算**出来的，不是挑好看：官方对 web 运行时只允许"两修饰键含 primary 且带
   * alt/shift"这类组合（`isWebBindingAllowed`），并且注册表在注册时把新命令的默认键与已注册命令
   * 比对、重叠即抛 `Conflicting shortcut defaults`。第一版用 `⌥⌘A`，正是官方 `session.archive`
   * 的 web 默认键。`test/shortcut-default.test.js` 会读已安装的官方 bundle 抽出默认键集合，断言本键
   * 不在其中——官方哪天占了 `KeyS`，那条用例先红，不用等到启动崩溃。
   */
  const HOTKEY = { code: 'KeyS', modifiers: ['primary', 'alt'] }
  const COMMAND_ID = 'send-image.screenshot'
  const LABEL = '截图并附上'
  /** 按钮正面的固定前缀；热键拼在它后面（`截图 ⌥⌘S`，owner 2026-10-17 要求）。 */
  const BUTTON_TEXT = '截图'
  const SLOT_NAME = 'conversation.input.left'
  const SLOT_ID = 'send-image-screenshot'
  const STYLE_ID = 'dsh-send-image-style'
  const BUTTON_CLASS = 'dsh-send-image-button'
  /** 提示浮层自己消失的时间；插件被禁用时不等它，直接撤掉。 */
  const TOAST_MS = 9000

  /**
   * 当前是不是 macOS：热键写法跟平台走（`⌥⌘S` / `Ctrl+Alt+S`），按钮正面要写对。
   *
   * 先读宿主自己在 `<html data-platform>` 上写的判定（官方同一处），取不到再看 UA；
   * 两者都没有时按 macOS 处理（本机与官方桌面版都是 macOS）。
   */
  function detectMac() {
    try {
      const flag = globalThis.document?.documentElement?.dataset?.platform
      if (typeof flag === 'string' && flag) return flag === 'darwin'
    } catch { /* 读不到就往下走 */ }
    try {
      return /Mac|iPhone|iPad|iPod/i.test(String(globalThis.navigator?.userAgent ?? ''))
    } catch {
      return true
    }
  }

  function detectPlatformKind() {
    try {
      const flag = globalThis.document?.documentElement?.dataset?.platform
      if (typeof flag === 'string' && flag) return flag
    } catch { /* 读不到就往下走 */ }
    try {
      const ua = String(globalThis.navigator?.userAgent ?? '')
      if (/Windows/i.test(ua)) return 'win32'
      if (/Mac|iPhone|iPad|iPod/i.test(ua)) return 'darwin'
      if (/Linux|X11/i.test(ua)) return 'linux'
    } catch { /* 读不到就按未知处理 */ }
    return ''
  }

  function screenshotSupported() {
    const kind = detectPlatformKind()
    return kind === '' || kind === 'darwin' || kind === 'win32'
  }

  /** 按钮正面：`截图 ⌥⌘S`（Windows 为 `截图 Ctrl+Alt+S`）——热键直接写在字上，不做悬停提示。 */
  function buttonText(isMac) {
    return `${BUTTON_TEXT} ${isMac ? '⌥⌘S' : 'Ctrl+Alt+S'}`
  }

  /** 读屏用的名字：把"这是截图按钮、热键是什么"说全（不是可见的悬停提示）。 */
  function buttonAria(isMac) {
    return `${BUTTON_TEXT}（快捷键：${isMac ? '⌥⌘S' : 'Ctrl+Alt+S'}）`
  }

  /**
   * 注入的样式表。
   *
   * 按钮那几条**只在降级路径上生效**：正常路径用官方 primitives 的 `Button`（与输入区里
   * 官方按钮同一套 CSS-module 类，颜色随主题、也不需要我们猜 token）。只有当宿主没有
   * `@deepseek-ai/dsh-client-ui-primitives`（老宿主）时，才退回这个自带 class 的裸 `button`，
   * 此时这几条按官方输入区控件的 token 兜底（变量缺失还有字面兜底值）；
   * 所以它们不再参与"像不像原生"这件事，不要照着它们调外观。
   */
  const CSS = [
    '#dsh-send-image-toast{position:fixed;z-index:2147483647;left:50%;transform:translateX(-50%);',
    'bottom:88px;max-width:min(560px,86vw);padding:10px 14px;border-radius:10px;',
    'background:rgba(32,32,36,.96);color:#fff;font-size:13px;line-height:1.5;',
    'box-shadow:0 8px 28px rgba(0,0,0,.28)}',
    // 降级路径（拿不到官方 primitives 时）的兜底观感：圆角/高度/字号/字重/内距照抄输入区里的
    // 官方触发器，文字用 `--dsw-alias-label-secondary`，`hover` 用官方交互底色，键盘聚焦用同一条
    // focus ring，禁用态用 `--dsw-alias-label-dimmed`；变量缺失时有兜底值。
    '.dsh-send-image-button{border-radius:var(--dsw-radius-sm,8px);height:28px;',
    'color:var(--dsw-alias-label-secondary,inherit);background:none;border:none;cursor:pointer;',
    'align-items:center;gap:4px;padding:0 8px;font:inherit;font-size:13px;font-weight:500;',
    'line-height:20px;display:inline-flex}',
    '.dsh-send-image-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(15,17,21,.06))}',
    '.dsh-send-image-button:focus-visible{outline:none;box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary,#4176e6))}',
    '.dsh-send-image-button:disabled{color:var(--dsw-alias-label-dimmed,inherit);cursor:default}',
    '.dsh-send-image-toolview{max-width:100%;overflow:hidden}',
    '.dsh-send-image-result{max-width:100%;overflow:hidden}',
    '.dsh-send-image-tooltext{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary,inherit);white-space:pre-wrap;overflow-wrap:anywhere}',
  ].join('')

  /** 出问题时只写日志，绝不把异常抛出插件边界。 */
  function report(ctx, message) {
    const text = `send-image: ${message}`
    try {
      if (typeof ctx?.logger?.warn === 'function') ctx.logger.warn(text)
      else console.warn(text)
    } catch {
      /* 连日志都写不了就算了，不能因此失败 */
    }
  }

  /** 可读的失败原因。 */
  function describe(error) {
    if (error instanceof Error) return error.message
    return String(error)
  }

  /**
   * 样式表：只在页面里存在一份。
   *
   * 用带 id 的 `<style>` 而不是给每个元素写内联样式，是为了"禁用即退场"只有一处要清。
   */
  function ensureStyle() {
    if (typeof document === 'undefined' || !document.head) return null
    const existing = document.getElementById(STYLE_ID)
    if (existing !== null && existing !== undefined) return existing
    const style = document.createElement('style')
    style.id = STYLE_ID
    style.textContent = CSS
    document.head.appendChild(style)
    return style
  }

  /** 浮层：同一时刻最多一个；记在 state 上，插件退场时一起撤掉。 */
  function notify(state, message) {
    const text = String(message ?? '').trim()
    if (!text) return
    if (typeof document === 'undefined' || !document.body) {
      console.warn(`send-image: ${text}`)
      return
    }
    state.dismissToast?.()
    const box = document.createElement('div')
    box.id = 'dsh-send-image-toast'
    box.setAttribute('role', 'status')
    box.textContent = text
    document.body.appendChild(box)
    const timer = setTimeout(() => dismiss(), TOAST_MS)
    const dismiss = () => {
      clearTimeout(timer)
      box.remove?.()
      if (state.dismissToast === dismiss) state.dismissToast = null
    }
    state.dismissToast = dismiss
  }

  /** 让宿主去截一张；成功拿到 PNG 字节，否则拿到分类与提示。 */
  async function requestCapture(sessionId) {
    const response = await fetch(ROUTE, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    })
    const type = String(response.headers?.get?.('content-type') ?? '')
    if (response.ok && type.includes('image/png')) {
      return { kind: 'ok', blob: await response.blob() }
    }
    const payload = await response.json().catch(() => undefined)
    return { kind: payload?.kind ?? 'failed', message: payload?.message }
  }

  /**
   * 把图片交给官方附件栏：合成一次 drop。
   *
   * 只进入待发送栏，不触发发送——这是官方没有公开"插入草稿附件"API 时唯一既走官方校验、
   * 又不发送的路径。
   */
  function attachToComposer(blob) {
    const file = new File([blob], `shot-${Date.now()}.png`, { type: 'image/png' })
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(file)
    document.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }))
  }

  /** 插件实例的全部可变状态（fiber 一份；退场后不再写页面）。 */
  function makeState() {
    return { session: '', busy: false, disposed: false, style: null, dismissToast: null }
  }

  /** 建立本插件在页面上持有的资源，返回它们的清理函数。 */
  function ownPageResources(state) {
    state.style = ensureStyle()
    return () => {
      state.disposed = true
      state.dismissToast?.()
      state.style?.remove?.()
      state.style = null
    }
  }

  /** 一次触发的完整动作：请求宿主 → 成功则交给附件栏，其余按分类反馈。 */
  function makeRunner(state) {
    return async () => {
      if (state.busy || state.disposed) return
      state.busy = true
      try {
        const result = await requestCapture(state.session)
        if (state.disposed) return
        if (result.kind === 'ok') attachToComposer(result.blob)
        else if (result.kind !== 'cancelled') notify(state, result.message ?? '截图失败')
      } catch (error) {
        if (!state.disposed) notify(state, `截图失败：${describe(error)}`)
      } finally {
        state.busy = false
      }
    }
  }

  /** 注册 ⌥⌘S：页面空白处与输入框里都生效，模态打开时不抢键。 */
  function registerShortcut(ctx, state) {
    try {
      ctx.effect(() => ctx.shortcuts.register({
        id: COMMAND_ID,
        label: () => LABEL,
        aliases: ['screenshot', 'snip'],
        defaults: {
          'desktop:macos': HOTKEY,
          'desktop:windows': HOTKEY,
          'web:macos': HOTKEY,
          'web:windows': HOTKEY,
        },
        regions: ['page', 'editable'],
        modals: [],
        resolve: () => ({ status: 'handled', run: state.runCapture }),
      }), 'send-image: screenshot command')
    } catch (error) {
      report(ctx, `快捷键没注册上（按钮仍可用）：${describe(error)}`)
    }
  }

  /**
   * 宿主 `Button` 是不是能直接交给 `createElement` 的组件类型。
   *
   * **不能用 `typeof === 'function'` 判**：官方 primitives 的 `Button` 是
   * `forwardRef(...)` 的返回值，那是一个带 `$$typeof` 的对象，不是函数。2026-10-17
   * 那次"改成原生外观"就是死在这一点上——判断永远为假，插件一直在走自己画的裸
   * `button`，按钮观感因此和旁边那一排始终不是一套。
   */
  function isRenderableComponent(value) {
    if (typeof value === 'function') return true
    if (value === null || typeof value !== 'object') return false
    const tag = value.$$typeof
    return tag === Symbol.for('react.forward_ref')
      || tag === Symbol.for('react.memo')
      || tag === Symbol.for('react.lazy')
  }

  /**
   * 输入区左侧按钮：给不知道快捷键的人一个入口，也是热键冲突时的唯一出路。
   *
   * 外观交给**官方 primitives 的 `Button`**（`ghost` + `sm`，与输入区里那一排官方控件同族）：
   * 宿主换主题、改按钮样式都自动跟随，不需要插件去猜 token。
   *
   * 热键直接写在按钮正面（`截图 ⌥⌘S`），**不做悬停提示**（owner 2026-10-17 要求：光标提示的
   * 出现时机不由插件掌握，写在字上最稳）。因此这里既不挂原生 `title`，也不用官方 `Tooltip`。
   * 拿不到 `Button`（老宿主）时退回自带 class 的裸 `button`（样式见 CSS 里那几条兜底规则），
   * 保证按钮在任何宿主上都还在；那条路径**每次渲染都补一次样式表**——热更换代会把共享的
   * `<style>` 一起撤掉，撤掉之后裸按钮就退化成浏览器默认的灰底描边（2026-10-17 就是这样）。
   */
  function registerButton(ctx, state, React, primitives) {
    const isMac = detectMac()
    const text = buttonText(isMac)
    const aria = buttonAria(isMac)
    const OfficialButton = primitives?.Button
    const official = isRenderableComponent(OfficialButton)
    try {
      ctx.slots.inject(SLOT_NAME, () => ctx.slots.register(
        { name: SLOT_NAME, id: SLOT_ID, order: 40, label: () => LABEL },
        (props) => {
          state.session = props?.sessionId ?? state.session
          const onClick = () => state.runCapture()
          if (official) {
            return React.createElement(OfficialButton, {
              // ghost = 透明底、无描边、悬停才有底色；sm = 28px 高，与输入区那一排同尺寸。
              variant: 'ghost',
              size: 'sm',
              'aria-label': aria,
              onClick,
            }, text)
          }
          // 兜底路径：每次渲染确认样式表还在（热更换代会撤掉共享的 <style>）。
          ensureStyle()
          return React.createElement('button', {
            type: 'button',
            className: BUTTON_CLASS,
            'aria-label': aria,
            onClick,
          }, text)
        },
      ))
    } catch (error) {
      report(ctx, `输入区按钮没注册上：${describe(error)}`)
    }
  }

  /** 让桌面端与 Web 端在 send_image 的工具卡里真正看到图片。 */
  function registerSendImageToolview(targetCtx) {
    if (typeof targetCtx?.slots?.inject !== 'function') return
    function SendImageToolview(props) {
      const block = props?.block
      const content = props?.phase === 'result' && Array.isArray(block?.content) ? block.content : []
      const images = []
      const texts = []
      for (const part of content) {
        if (part?.type === 'image' && typeof part.attachment?.attachmentId === 'string' && part.attachment.attachmentId) {
          images.push({ attachment: part.attachment })
        } else if (part?.type === 'text' && typeof part.text === 'string') {
          texts.push(part.text)
        }
      }
      const gallery = images.length > 0 && typeof props?.renderFactorySlot === 'function'
        && typeof props?.loadImage === 'function'
        ? props.renderFactorySlot('conversation.images.content', {
          images, loadImage: props.loadImage, align: 'start',
        })
        : null
      const children = []
      if (gallery) {
        children.push(React.createElement('div', { className: 'dsh-send-image-toolview', key: 'gallery' }, gallery))
      }
      if (texts.length > 0) {
        children.push(React.createElement('div', { className: 'dsh-send-image-tooltext', key: 'text' }, texts.join('\n')))
      }
      if (images.length > 0 && !gallery) {
        children.push(React.createElement('div', { className: 'dsh-send-image-tooltext', key: 'unavailable' }, '图片暂时无法显示'))
      }
      if (children.length === 0) {
        children.push(React.createElement('div', { className: 'dsh-send-image-tooltext', key: 'waiting' },
          props?.phase === 'result' ? '没有可显示的图片结果' : '正在发送图片…'))
      }
      const title = props?.phase === 'result'
        ? (block?.isError ? '发送图片失败' : '发送图片')
        : '发送图片…'
      if (ui?.DisclosureRow) {
        // 图片是发送结果本身：卡片常开，不再让用户为了看图再点一次。
        const icon = ui.IconScreenshotOutlineRegular
          ? React.createElement(ui.IconScreenshotOutlineRegular, { size: 14 })
          : null
        return React.createElement(ui.DisclosureRow, {
          icon, title, open: true, expandable: false, onToggle: () => {},
        }, children)
      }
      return React.createElement('div', { className: 'dsh-send-image-toolview' }, children)
    }
    try {
      targetCtx.slots.inject('tool.call.toolview', () => targetCtx.slots.register(
        { name: 'tool.call.toolview', key: 'send_image' }, SendImageToolview))
    } catch (error) {
      report(targetCtx, `图片卡片没注册上：${describe(error)}`)
    }
  }

  /**
   * 发图结果另起一条会话行，留在过程折叠之外；工具卡与过程区保持原样。
   * 只看 send_image 的 tool/call 与带图 tool/result，节点数据同样从会话事件重建。
   */
  function registerSendImageResultRow(targetCtx, React) {
    if (typeof targetCtx?.inject !== 'function') return

    function SendImageResultView(props) {
      const data = props?.node?.data
      const images = Array.isArray(data?.images) ? data.images : []
      if (images.length === 0) return null
      const gallery = typeof props?.renderFactorySlot === 'function'
        && typeof props?.loadImage === 'function'
        ? props.renderFactorySlot('conversation.images.content', {
          images, loadImage: props.loadImage, align: 'start',
        })
        : null
      if (gallery) {
        return React.createElement('div', { className: 'dsh-send-image-result' }, gallery)
      }
      return React.createElement('div', {
        className: 'dsh-send-image-result dsh-send-image-tooltext',
      }, '图片暂时无法显示')
    }

    try {
      targetCtx.inject(['uiConversation'], (scope) => {
        const events = scope?.uiConversation?.events
        if (typeof events?.register !== 'function') return
        const definition = {
          kind: 'send-image-result',
          target: 'chat',
          match(event) {
            if (event?.type === 'tool/call') {
              if (event.data?.name !== 'send_image' || typeof event.data.callId !== 'string') return null
              return { id: event.data.callId, role: 'start' }
            }
            if (event?.type === 'tool/result' && event.surfaceOp === 'append') {
              const message = event.data?.message
              const content = message?.content
              if (!Array.isArray(content) || !content.some(part => part?.type === 'image')) return null
              const callId = typeof message?.source?.callId === 'string'
                ? message.source.callId
                : typeof message?.toolCallId === 'string' ? message.toolCallId : undefined
              return callId === undefined ? null : { id: callId, role: 'update' }
            }
            return null
          },
          start(_context, match) {
            return { name: match.event.data.name, images: null, anchorSeq: undefined }
          },
          update(context, match) {
            const event = match.event
            if (context.start?.event?.data?.name !== 'send_image') return context.state
            const content = event.data?.message?.content
            if (!Array.isArray(content)) return context.state
            const images = []
            for (const part of content) {
              if (part?.type === 'image' && typeof part.attachment?.attachmentId === 'string') {
                images.push({ attachment: part.attachment })
              }
            }
            if (images.length === 0) return context.state
            return { ...context.state, images, anchorSeq: event.seq }
          },
          buildViewNode(context) {
            const state = context.state
            if (context.start?.event?.data?.name !== 'send_image') return null
            if (!Array.isArray(state?.images) || state.images.length === 0) return null
            const current = context.current?.get?.('chat')
            if (current?.kind === 'send-image-result'
              && current.data?.images === state.images
              && current.anchorSeq === state.anchorSeq) return current
            return {
              key: context.key,
              kind: 'send-image-result',
              id: context.id,
              target: 'chat',
              anchorSeq: state.anchorSeq,
              location: context.start?.location ?? context.matches[0]?.location ?? { kind: 'unresolved' },
              visibility: 'visible',
              groupTree: 'turn',
              data: { images: state.images },
            }
          },
        }
        if (typeof scope?.effect === 'function') {
          scope.effect(() => events.register(definition), 'send-image: result row definition')
        } else {
          events.register(definition)
        }
        scope.slots.inject('conversation.chat.node', () => scope.slots.register({
          name: 'conversation.chat.node',
          key: 'send-image-result',
        }, SendImageResultView))
      })
    } catch (error) {
      report(targetCtx, `发图结果行没注册上：${describe(error)}`)
    }
  }

  const state = makeState()
  state.runCapture = makeRunner(state)
  try {
    ctx.effect(() => ownPageResources(state), 'mobile-link: send-image page resources')
  } catch (error) {
    report(ctx, `发图页面资源没起来：${describe(error)}`)
  }
  if (screenshotSupported()) {
    try {
      registerButton(ctx, state, React, primitives)
    } catch (error) {
      report(ctx, `输入区按钮没注册上：${describe(error)}`)
    }
    try {
      if (typeof ctx.inject === 'function') {
        ctx.inject(['shortcuts'], (scope) => registerShortcut(scope, state))
      } else {
        registerShortcut(ctx, state)
      }
    } catch (error) {
      report(ctx, `快捷键没注册上（按钮仍可用）：${describe(error)}`)
    }
  }
  try {
    registerSendImageToolview(ctx)
  } catch (error) {
    report(ctx, `图片卡片没注册上：${describe(error)}`)
  }
  try {
    registerSendImageResultRow(ctx, React)
  } catch (error) {
    report(ctx, `发图结果行没注册上：${describe(error)}`)
  }
}

window.__ModuleLoader__.load({
  id: 'dsh-plugin-mobile-link',
  factory: (require) => {
    const module = { exports: {} }
    const exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })
    const React = require('react')
    let ui
    try {
      ui = require(PRIMITIVES)
    } catch (error) {
      ui = undefined
    }
    /** 两个入口各自降级：一个注册不上，另一个仍然可用。 */
    function apply(ctx) {
      LOCALE = resolveLocale(ctx)
      // 发图与截图入口跟移动连接面板同一包，但各自注册、各自失败降级。
      try {
        installSendImageClient(ctx, React, ui, ui)
      } catch (error) {
        report(ctx, `发图入口没注册上：${error instanceof Error ? error.message : String(error)}`)
      }
      if (!ui?.Modal || !ui?.Button || !ui?.StateDot) {
        // 官方原子组件是平台 seed 字（宿主启动时就冻结在模块表里），正常不会缺；缺了说明
        // 宿主形态不对，此时宁可不注册，也不摆一个与官方视觉无关的入口。
        report(ctx, T('官方原子组件不可用，移动端连接入口未注册'))
        return
      }
      const controller = createController()
      controller.bindUpdate(ctx)
      // 宿主切换语言时不重载面板：改写全局语言并推动一次重渲染，入口与小窗一起换。
      // 宿主切换语言时按同一套优先级重算，再推一次重渲染。
      const applyLocale = () => {
        LOCALE = resolveLocale(ctx)
        controller.store.set({ locale: LOCALE })
      }
      ctx.on?.('locale/change', applyLocale)
      const stopWatching = watchDocumentLanguage(applyLocale)
      if (stopWatching) ctx.effect(() => stopWatching, 'mobile-link: locale watcher')
      try {
        ctx.effect(() => controller.start(), 'mobile-link: panel state')
      } catch (error) {
        report(ctx, T('面板状态层没起来：${error}', { error: describe(error) }))
      }
      try {
        ctx.slots.inject(SLOT_ENTRY, () => ctx.slots.register(
          { name: SLOT_ENTRY, id: ENTRY_ID, order: 20, label: () => panelLabel() },
          makeEntry(React, controller, ui),
        ))
      } catch (error) {
        report(ctx, T('侧栏入口没注册上：${error}', { error: describe(error) }))
      }
      try {
        ctx.slots.inject(SLOT_OVERLAY, () => ctx.slots.register(
          { name: SLOT_OVERLAY, id: PANEL_ID },
          makePanel(React, controller, ui),
        ))
      } catch (error) {
        report(ctx, T('小窗没注册上：${error}', { error: describe(error) }))
      }
    }

    exports.inject = ['slots']
    exports.apply = apply

    return module.exports
  },
})
})()
