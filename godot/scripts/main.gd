extends Node2D

# ─── Constants ────────────────────────────────────────────────────────────────
const ARENA_SIZE := Vector2(3200, 2000)
const HERO_SPEED := 270.0
const ENEMY_SPEED := 108.0
const HERO_ATTACK_RANGE := 82.0
const HERO_ATTACK_COOLDOWN := 0.58

const EXP_TABLE: Array[int] = [
	50, 120, 210, 330, 480, 670, 900, 1180, 1520, 1920,
	2400, 2960, 3600, 4340, 5180, 6140, 7220, 8440, 9800, 11320,
	13020, 14920, 17040, 19400, 22020, 24920, 28120, 31640, 35500, 39720,
]

const MONSTER_TYPES: Dictionary = {
	"mouse": {"hp": 20, "attack": 4, "speed": 130.0, "exp": 8, "gold": 3, "color": [0.6, 0.5, 0.4], "size": 18.0},
	"wolf": {"hp": 45, "attack": 8, "speed": 145.0, "exp": 18, "gold": 7, "color": [0.4, 0.4, 0.5], "size": 26.0},
	"goblin": {"hp": 35, "attack": 6, "speed": 110.0, "exp": 12, "gold": 5, "color": [0.3, 0.7, 0.3], "size": 22.0},
	"skeleton": {"hp": 55, "attack": 10, "speed": 95.0, "exp": 22, "gold": 9, "color": [0.85, 0.85, 0.8], "size": 24.0},
	"spider": {"hp": 30, "attack": 7, "speed": 160.0, "exp": 14, "gold": 5, "color": [0.2, 0.15, 0.2], "size": 20.0},
	"ogre": {"hp": 120, "attack": 18, "speed": 70.0, "exp": 45, "gold": 18, "color": [0.55, 0.4, 0.3], "size": 38.0},
	"wraith": {"hp": 65, "attack": 14, "speed": 125.0, "exp": 30, "gold": 12, "color": [0.3, 0.1, 0.5], "size": 28.0},
	"demon": {"hp": 180, "attack": 24, "speed": 100.0, "exp": 65, "gold": 28, "color": [0.7, 0.1, 0.1], "size": 36.0},
}

const BOSS_DATA: Dictionary = {
	"goblin_lord": {"hp": 400, "attack": 28, "speed": 80.0, "exp": 200, "gold": 80, "color": [0.15, 0.55, 0.15], "size": 52.0},
}

# ─── Hero State ───────────────────────────────────────────────────────────────
var hero: Dictionary = {
	"pos": Vector2(ARENA_SIZE.x * 0.35, ARENA_SIZE.y * 0.5),
	"hp": 120, "max_hp": 120,
	"mp": 100, "max_mp": 100, "mp_regen": 8.0,
	"attack": 18, "defence": 5,
	"crit_chance": 0.12, "crit_multiplier": 2.0,
	"dodge_chance": 0.10,
	"level": 1, "exp": 0, "exp_to_next": 50,
	"gold": 0, "kills": 0,
	"attack_timer": 0.0, "facing": 1.0,
}

# ─── Game State ───────────────────────────────────────────────────────────────
var wave: int = 1
var wave_batch: int = 0
var enemies: Array[Dictionary] = []
var particles: Array[Dictionary] = []
var slashes: Array[Dictionary] = []
var gold_drops: Array[Dictionary] = []
var camera_pos: Vector2 = Vector2.ZERO
var game_over: bool = false
var game_over_timer: float = 0.0
var game_time: float = 0.0

# Combat feedback / juice
var attack_motion_timer: float = 0.0
var attack_motion_duration: float = 0.0
var attack_motion_strength: float = 0.0
var impact_flash_timer: float = 0.0
var impact_flash_duration: float = 0.0
var impact_flash_strength: float = 0.0
var impact_flash_color: Color = Color.WHITE
var camera_shake_timer: float = 0.0
var camera_shake_duration: float = 0.0
var camera_shake_strength: float = 0.0

var skills: Dictionary = {
	"whirlwind": {"cooldown": 0.0, "max_cooldown": 5.0, "mp_cost": 35},
	"charge": {"cooldown": 0.0, "max_cooldown": 4.0, "mp_cost": 25},
	"triple_slash": {"cooldown": 0.0, "max_cooldown": 3.5, "mp_cost": 30},
}

# ─── Skill Slot System (matches web app) ─────────────────────────────────────
const SKILL_COOLDOWN: float = 10.0
const SKILL_REWARD_INTERVAL: int = 5
const GACHA_PULL_COST: int = 1000

const SKILL_DEFS: Dictionary = {
	"charge": {"id": "charge", "name": "Charge", "icon": "⚡", "base_mp": 25, "description": "Rush and slam for heavy damage."},
	"whirlwind": {"id": "whirlwind", "name": "Whirlwind", "icon": "🌀", "base_mp": 35, "description": "Spin and hit all nearby enemies."},
	"triple_slash": {"id": "triple_slash", "name": "Triple Slash", "icon": "🗡️", "base_mp": 30, "description": "Strike 3 times in a fast combo."},
}

# 4 skill slots + 1 heal slot (matching web)
var skill_slots: Array[Dictionary] = [
	{"id": 1, "item": null, "cooldown": 0.0},
	{"id": 2, "item": null, "cooldown": 0.0},
	{"id": 3, "item": null, "cooldown": 0.0},
	{"id": 4, "item": null, "cooldown": 0.0},
]
var heal_slot: Dictionary = {"item": null, "cooldown": 0.0}
var skill_points: int = 1
var claimed_skill_levels: Array[int] = []
var skill_choice_visible: bool = false
var skill_choice_panel: PanelContainer

# ─── Equipment (simple) ──────────────────────────────────────────────────────
var equipment: Dictionary = {
	"weapon": null,
	"armor": null,
	"accessory": null,
}

var inventory: Array[Dictionary] = []
const INVENTORY_MAX: int = 32
var gems: int = 0
var gacha_stats: Dictionary = {"weapon_pulls": 0, "armor_pulls": 0}

# ─── Battle Log ──────────────────────────────────────────────────────────────
var log_messages: Array[String] = []
const LOG_MAX: int = 6

# ─── HUD Node References ─────────────────────────────────────────────────────
var hud: CanvasLayer
var skill_buttons: Dictionary = {}

# ─── Mobile UI Safe Area (visible rect padding) ──────────────────────────────
# When using stretch/aspect="expand", Godot can crop the viewport.
# We compute how much is cropped on each side and push HUD elements in so
# touch controls and panels stay fully visible on mobile portrait.
var _safe_pad_left: float = 0.0
var _safe_pad_right: float = 0.0
var _safe_pad_top: float = 0.0
var _safe_pad_bottom: float = 0.0

# Header
var header_wave: Label
var header_kills: Label
var header_gold: Label
var header_gems: Label
var header_timer: Label
var settings_btn: Button
var settings_window: PanelContainer
var settings_visible: bool = false
var settings_controls: Dictionary = {}
var game_settings: Dictionary = {
	"bgm_volume": 30,
	"sfx_volume": 100,
	"bgm_muted": false,
	"sfx_muted": false,
	"chat_notifications": true,
	"auto_heal": false,
	"auto_loot": true,
	"show_damage_numbers": true,
	"screen_shake": true,
	"show_hp_bars": true,
	"show_battle_log": true,
	"show_particles": true,
}

# Left HUD
var name_label: Label
var hp_bar: ProgressBar
var hp_text_label: Label
var mp_bar: ProgressBar
var mp_text_label: Label

# Bottom
var exp_bar: ProgressBar
var exp_text_label: Label
var battle_log_panel: PanelContainer
var log_vbox: VBoxContainer

# Inventory & Town
var inv_window: PanelContainer
var inv_grid: GridContainer
var inv_equip_labels: Dictionary = {}
var inv_stats_label: Label
var inv_visible: bool = false
var town_btn: Button
var in_town: bool = false
var town_hero_pos: Vector2 = Vector2.ZERO
var town_npcs: Array[Dictionary] = []
var shop_window: PanelContainer
var shop_items_vbox: VBoxContainer
var shop_visible: bool = false
var current_shop: String = ""

# Chat
var chat_panel: PanelContainer
var chat_messages_vbox: VBoxContainer
var chat_input: LineEdit
var chat_history: Array[String] = []
const CHAT_MAX: int = 12
var chat_visible: bool = true
var chat_toggle_btn: Button

# Mobile Touch Controls
var touch_active: bool = false
var joystick_origin: Vector2 = Vector2.ZERO
var joystick_current: Vector2 = Vector2.ZERO
var joystick_touch_idx: int = -1
var touch_direction: Vector2 = Vector2.ZERO
var dpad_container: Control
var mobile_action_container: VBoxContainer

func _ready() -> void:
	randomize()
	_cache_visible_safe_area_padding()
	_load_settings()
	_build_hud()
	# Give one starter skill point so learning works immediately.
	skill_points = max(skill_points, 1)
	_show_skill_choice()
	_spawn_wave()
	_add_log("Wave 1 — battle begins!")

func _cache_visible_safe_area_padding() -> void:
	var visible := get_viewport().get_visible_rect()
	var full := Rect2(Vector2.ZERO, get_viewport_rect().size)

	_safe_pad_left = maxf(0.0, visible.position.x - full.position.x)
	_safe_pad_top = maxf(0.0, visible.position.y - full.position.y)
	_safe_pad_right = maxf(0.0, (full.position.x + full.size.x) - (visible.position.x + visible.size.x))
	_safe_pad_bottom = maxf(0.0, (full.position.y + full.size.y) - (visible.position.y + visible.size.y))

func _process(delta: float) -> void:
	_update_combat_feedback(delta)

	if game_over:
		game_over_timer += delta
		_update_particles(delta)
		queue_redraw()
		return

	if in_town:
		_update_town(delta)
		_update_hud()
		queue_redraw()
		return

	game_time += delta
	_update_skills(delta)
	_update_enemies(delta)
	_update_hero(delta)
	_update_gold_drops(delta)
	_update_particles(delta)
	_update_camera(delta)
	_regen_mp(delta)
	_auto_heal_if_needed()
	_update_hud()
	queue_redraw()

func _draw() -> void:
	if in_town:
		_draw_town()
		return
	draw_set_transform(-camera_pos)
	_draw_arena()
	_draw_gold_drops()
	_draw_enemies()
	_draw_hero()
	_draw_effects()
	_draw_impact_flash()
	if game_over:
		_draw_game_over()

func _update_combat_feedback(delta: float) -> void:
	attack_motion_timer = maxf(0.0, attack_motion_timer - delta)
	impact_flash_timer = maxf(0.0, impact_flash_timer - delta)
	camera_shake_timer = maxf(0.0, camera_shake_timer - delta)


# ══════════════════════════════════════════════════════════════════════════════
# HUD CONSTRUCTION — matches web app layout
# ══════════════════════════════════════════════════════════════════════════════

func _build_hud() -> void:
	hud = CanvasLayer.new()
	hud.layer = 10
	add_child(hud)
	_build_header()
	_build_left_hud()
	_build_exp_bar()
	# Skill slots removed for mobile polish; keep skill choice overlay.
	_build_skill_choice_panel()
	_build_battle_log()
	_build_right_buttons()
	_build_chat()
	_build_chat_toggle_button()
	_build_mobile_controls()
	_build_settings_window()
	_apply_settings()


# ─── Header Strip (top, full width) ──────────────────────────────────────────
func _build_header() -> void:
	var panel: PanelContainer = PanelContainer.new()
	panel.set_anchors_preset(Control.PRESET_TOP_WIDE)
	panel.offset_bottom = 42 + _safe_pad_top
	var style: StyleBoxFlat = StyleBoxFlat.new()
	style.bg_color = Color(0.06, 0.07, 0.14, 0.95)
	style.border_color = Color(0.2, 0.27, 0.4)
	style.border_width_bottom = 2
	style.content_margin_left = 14
	style.content_margin_right = 14
	style.content_margin_top = 4
	style.content_margin_bottom = 4
	panel.add_theme_stylebox_override("panel", style)
	hud.add_child(panel)

	var hbox: HBoxContainer = HBoxContainer.new()
	hbox.add_theme_constant_override("separation", 20)
	hbox.alignment = BoxContainer.ALIGNMENT_CENTER
	panel.add_child(hbox)

	# Brand
	var brand: Label = Label.new()
	brand.text = "Himeco Quest"
	brand.add_theme_font_size_override("font_size", 15)
	brand.add_theme_color_override("font_color", Color(0.53, 0.87, 1.0))
	hbox.add_child(brand)

	# Spacer
	var spacer: Control = Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hbox.add_child(spacer)

	# Stats row
	header_timer = _make_header_stat(hbox, "⏱")
	header_wave = _make_header_stat(hbox, "🌊")
	header_kills = _make_header_stat(hbox, "💀")
	header_gold = _make_header_stat(hbox, "💰")
	header_gems = _make_header_stat(hbox, "💎")
	header_gems.add_theme_color_override("font_color", Color(0.4, 0.91, 0.98))

	settings_btn = Button.new()
	settings_btn.text = "⚙️"
	settings_btn.tooltip_text = "Settings"
	_apply_mobile_button_theme(
		settings_btn,
		Color(0.16, 0.20, 0.31, 0.82),
		Color(0.34, 0.42, 0.58, 0.55),
		Color(0.74, 0.87, 1.0),
		16,
		Vector2(34, 30)
	)
	settings_btn.pressed.connect(_toggle_settings)
	hbox.add_child(settings_btn)

func _make_header_stat(parent: HBoxContainer, icon_text: String) -> Label:
	var container: HBoxContainer = HBoxContainer.new()
	container.add_theme_constant_override("separation", 4)
	parent.add_child(container)

	var icon: Label = Label.new()
	icon.text = icon_text
	icon.add_theme_font_size_override("font_size", 13)
	container.add_child(icon)

	var value: Label = Label.new()
	value.text = "0"
	value.add_theme_font_size_override("font_size", 14)
	value.add_theme_color_override("font_color", Color(0.9, 0.95, 1.0))
	container.add_child(value)
	return value

func _build_settings_window() -> void:
	settings_window = PanelContainer.new()
	settings_window.set_anchors_preset(Control.PRESET_CENTER)
	settings_window.offset_left = -210
	settings_window.offset_right = 210
	settings_window.offset_top = -280
	settings_window.offset_bottom = 280
	settings_window.visible = false
	var style: StyleBoxFlat = StyleBoxFlat.new()
	style.bg_color = Color(0.06, 0.06, 0.12, 0.97)
	style.border_color = Color(0.58, 0.58, 0.78, 0.34)
	style.set_border_width_all(2)
	style.corner_radius_top_left = 8
	style.corner_radius_top_right = 8
	style.corner_radius_bottom_left = 8
	style.corner_radius_bottom_right = 8
	style.content_margin_left = 0
	style.content_margin_right = 0
	style.content_margin_top = 0
	style.content_margin_bottom = 0
	settings_window.add_theme_stylebox_override("panel", style)
	hud.add_child(settings_window)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 0)
	settings_window.add_child(vbox)

	var header: HBoxContainer = HBoxContainer.new()
	header.add_theme_constant_override("separation", 8)
	header.add_theme_stylebox_override("panel", _make_panel_style(Color(0.16, 0.16, 0.24, 0.84), Color(0.58, 0.58, 0.78, 0.22), 1, 7, 10))
	vbox.add_child(header)
	var title: Label = Label.new()
	title.text = "⚙️ Settings"
	title.add_theme_font_size_override("font_size", 14)
	title.add_theme_color_override("font_color", Color(0.80, 0.80, 1.0))
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(title)
	var close_btn: Button = Button.new()
	close_btn.text = "✕"
	_apply_mobile_button_theme(
		close_btn,
		Color(0.3, 0.12, 0.12, 0.82),
		Color(0.82, 0.35, 0.35, 0.40),
		Color(0.97, 0.82, 0.82),
		14,
		Vector2(36, 30)
	)
	close_btn.pressed.connect(_toggle_settings)
	header.add_child(close_btn)

	var scroll: ScrollContainer = ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vbox.add_child(scroll)

	var body: VBoxContainer = VBoxContainer.new()
	body.add_theme_constant_override("separation", 14)
	body.add_theme_stylebox_override("panel", _make_panel_style(Color(0, 0, 0, 0), Color(0, 0, 0, 0), 0, 0, 14))
	scroll.add_child(body)

	var audio_section: VBoxContainer = _settings_add_section(body, "🔊 Audio")
	_settings_add_slider(audio_section, "BGM Volume", "bgm_volume", 0, 100, true)
	_settings_add_slider(audio_section, "SFX Volume", "sfx_volume", 0, 100, true)
	_settings_add_toggle(audio_section, "Mute BGM", "bgm_muted", true)
	_settings_add_toggle(audio_section, "Mute SFX", "sfx_muted", true)
	_settings_add_toggle(audio_section, "Chat notification sounds", "chat_notifications", true)

	var gameplay_section: VBoxContainer = _settings_add_section(body, "🎮 Gameplay")
	_settings_add_toggle(gameplay_section, "Auto-use potions below 30% HP", "auto_heal")
	_settings_add_toggle(gameplay_section, "Auto-pickup loot", "auto_loot")
	_settings_add_toggle(gameplay_section, "Show damage numbers", "show_damage_numbers")
	_settings_add_toggle(gameplay_section, "Screen shake", "screen_shake")

	var display_section: VBoxContainer = _settings_add_section(body, "📺 Display")
	_settings_add_toggle(display_section, "Show monster HP bars", "show_hp_bars")
	_settings_add_toggle(display_section, "Show battle log", "show_battle_log")
	_settings_add_toggle(display_section, "Show particles/effects", "show_particles")
	_settings_add_action(display_section, "Toggle Fullscreen", Callable(self, "_toggle_fullscreen"))

	var data_section: VBoxContainer = _settings_add_section(body, "💾 Data")
	_settings_add_action(data_section, "Save Settings Now", Callable(self, "_save_settings_action"))
	_settings_add_action(data_section, "Reset Current Run", Callable(self, "_restart_game"))
	_settings_add_action(data_section, "Export Save (planned)", Callable(self, "_settings_noop"), true)
	_settings_add_action(data_section, "Import Save (planned)", Callable(self, "_settings_noop"), true)

	var login_section: VBoxContainer = _settings_add_section(body, "📱 Mobile Login")
	_settings_add_action(login_section, "iOS: Sign in with Apple (planned)", Callable(self, "_settings_noop"), true)
	_settings_add_action(login_section, "Android: Google Play Games (planned)", Callable(self, "_settings_noop"), true)
	_settings_add_action(login_section, "Cloud save sync (planned)", Callable(self, "_settings_noop"), true)

	var support_section: VBoxContainer = _settings_add_section(body, "❤️ Support")
	_settings_add_action(support_section, "Support links coming soon", Callable(self, "_settings_noop"), true)

	_refresh_settings_window()

func _toggle_settings() -> void:
	settings_visible = not settings_visible
	settings_window.visible = settings_visible
	if settings_visible:
		_refresh_settings_window()

func _refresh_settings_window() -> void:
	for key: String in settings_controls.keys():
		var control: Control = settings_controls[key]
		if control is CheckBox:
			(control as CheckBox).button_pressed = bool(game_settings[key])
		elif control is HSlider:
			(control as HSlider).value = float(game_settings[key])
			var label: Label = control.get_meta("value_label") as Label
			if label:
				label.text = "%d%%" % int(game_settings[key])

func _toggle_fullscreen() -> void:
	var mode: int = DisplayServer.window_get_mode()
	if mode == DisplayServer.WINDOW_MODE_FULLSCREEN:
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_WINDOWED)
	else:
		DisplayServer.window_set_mode(DisplayServer.WINDOW_MODE_FULLSCREEN)

func _settings_add_section(parent: VBoxContainer, title_text: String) -> VBoxContainer:
	var section: VBoxContainer = VBoxContainer.new()
	section.add_theme_constant_override("separation", 8)
	parent.add_child(section)
	var title: Label = Label.new()
	title.text = title_text.to_upper()
	title.add_theme_font_size_override("font_size", 12)
	title.add_theme_color_override("font_color", Color(0.67, 0.67, 0.86))
	title.add_theme_stylebox_override("normal", _make_panel_style(Color(0, 0, 0, 0), Color(0.39, 0.39, 0.58, 0.22), 0, 0, 2))
	section.add_child(title)
	return section

func _settings_add_toggle(parent: VBoxContainer, label_text: String, setting_key: String, disabled: bool = false) -> void:
	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	parent.add_child(row)
	var label: Label = Label.new()
	label.text = label_text
	label.add_theme_font_size_override("font_size", 12)
	label.add_theme_color_override("font_color", Color(0.78, 0.78, 0.82) if not disabled else Color(0.45, 0.45, 0.50))
	label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(label)
	var box: CheckBox = CheckBox.new()
	box.button_pressed = bool(game_settings[setting_key])
	box.disabled = disabled
	box.tooltip_text = "Planned for the audio backend" if disabled else ""
	var captured_key: String = setting_key
	box.toggled.connect(func(value: bool) -> void: _set_setting(captured_key, value))
	row.add_child(box)
	settings_controls[setting_key] = box

func _settings_add_slider(parent: VBoxContainer, label_text: String, setting_key: String, min_value: int, max_value: int, disabled: bool = false) -> void:
	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	parent.add_child(row)
	var label: Label = Label.new()
	label.text = label_text
	label.add_theme_font_size_override("font_size", 12)
	label.add_theme_color_override("font_color", Color(0.78, 0.78, 0.82) if not disabled else Color(0.45, 0.45, 0.50))
	label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(label)
	var slider: HSlider = HSlider.new()
	slider.min_value = min_value
	slider.max_value = max_value
	slider.value = float(game_settings[setting_key])
	slider.custom_minimum_size = Vector2(108, 24)
	slider.editable = not disabled
	slider.tooltip_text = "Planned for the audio backend" if disabled else ""
	row.add_child(slider)
	var value_label: Label = Label.new()
	value_label.text = "%d%%" % int(game_settings[setting_key])
	value_label.custom_minimum_size.x = 38
	value_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	value_label.add_theme_font_size_override("font_size", 11)
	value_label.add_theme_color_override("font_color", Color(0.58, 0.58, 0.64))
	row.add_child(value_label)
	slider.set_meta("value_label", value_label)
	var captured_key: String = setting_key
	slider.value_changed.connect(func(value: float) -> void: _set_setting(captured_key, int(value)))
	settings_controls[setting_key] = slider

func _settings_add_action(parent: VBoxContainer, label_text: String, callback: Callable, disabled: bool = false) -> void:
	var btn: Button = Button.new()
	btn.text = label_text
	btn.disabled = disabled
	_apply_mobile_button_theme(
		btn,
		Color(0.18, 0.18, 0.30, 0.82),
		Color(0.42, 0.42, 0.62, 0.36),
		Color(0.82, 0.82, 0.90) if not disabled else Color(0.45, 0.45, 0.50),
		11,
		Vector2(0, 34)
	)
	if not disabled and callback.is_valid():
		btn.pressed.connect(callback)
	parent.add_child(btn)

func _set_setting(setting_key: String, value: Variant) -> void:
	game_settings[setting_key] = value
	_apply_settings()
	_save_settings()

func _apply_settings() -> void:
	if battle_log_panel:
		battle_log_panel.visible = bool(game_settings.show_battle_log)

func _load_settings() -> void:
	var cfg: ConfigFile = ConfigFile.new()
	if cfg.load("user://himeco_settings.cfg") != OK:
		return
	for key: String in game_settings.keys():
		if cfg.has_section_key("settings", key):
			game_settings[key] = cfg.get_value("settings", key, game_settings[key])

func _save_settings() -> void:
	var cfg: ConfigFile = ConfigFile.new()
	for key: String in game_settings.keys():
		cfg.set_value("settings", key, game_settings[key])
	cfg.save("user://himeco_settings.cfg")

func _save_settings_action() -> void:
	_save_settings()
	_add_log("💾 Settings saved")

func _settings_noop() -> void:
	pass

func _apply_mobile_button_theme(
	btn: Button,
	base_bg: Color,
	border: Color,
	font_color: Color,
	font_size: int,
	min_size: Vector2
) -> void:
	btn.custom_minimum_size = min_size
	btn.add_theme_font_size_override("font_size", font_size)
	btn.add_theme_color_override("font_color", font_color)

	var normal: StyleBoxFlat = StyleBoxFlat.new()
	normal.bg_color = base_bg
	normal.border_color = border
	normal.set_border_width_all(1)
	normal.corner_radius_top_left = 8
	normal.corner_radius_top_right = 8
	normal.corner_radius_bottom_left = 8
	normal.corner_radius_bottom_right = 8
	btn.add_theme_stylebox_override("normal", normal)

	var hover: StyleBoxFlat = normal.duplicate()
	hover.bg_color = Color(minf(1.0, base_bg.r + 0.06), minf(1.0, base_bg.g + 0.06), minf(1.0, base_bg.b + 0.06), minf(1.0, base_bg.a + 0.10))
	hover.border_color = Color(minf(1.0, border.r + 0.18), minf(1.0, border.g + 0.18), minf(1.0, border.b + 0.18), minf(1.0, border.a + 0.12))
	btn.add_theme_stylebox_override("hover", hover)

	var pressed: StyleBoxFlat = normal.duplicate()
	pressed.bg_color = Color(maxf(0.0, base_bg.r - 0.05), maxf(0.0, base_bg.g - 0.05), maxf(0.0, base_bg.b - 0.05), base_bg.a)
	btn.add_theme_stylebox_override("pressed", pressed)

	var disabled: StyleBoxFlat = normal.duplicate()
	disabled.bg_color = Color(0.12, 0.12, 0.14, 0.45)
	disabled.border_color = Color(0.35, 0.35, 0.42, 0.25)
	btn.add_theme_stylebox_override("disabled", disabled)
	btn.add_theme_color_override("font_disabled_color", Color(0.52, 0.52, 0.58))


# ─── Left HUD (hero name, HP bar, MP bar) ────────────────────────────────────
func _build_left_hud() -> void:
	var margin: MarginContainer = MarginContainer.new()
	margin.set_anchors_preset(Control.PRESET_TOP_LEFT)
	margin.offset_top = 50 + _safe_pad_top
	margin.offset_left = 16 + _safe_pad_left
	margin.offset_right = 300 + _safe_pad_left
	margin.offset_bottom = 200 + _safe_pad_top
	hud.add_child(margin)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 6)
	margin.add_child(vbox)

	# Hero name + level row
	var name_row: HBoxContainer = HBoxContainer.new()
	name_row.add_theme_constant_override("separation", 10)
	vbox.add_child(name_row)

	name_label = Label.new()
	name_label.text = "Rosa  Lv. 1"
	name_label.add_theme_font_size_override("font_size", 16)
	name_label.add_theme_color_override("font_color", Color(1.0, 0.41, 0.71))
	name_row.add_child(name_label)

	# HP bar
	var hp_row: HBoxContainer = HBoxContainer.new()
	hp_row.add_theme_constant_override("separation", 8)
	vbox.add_child(hp_row)

	var hp_lbl: Label = Label.new()
	hp_lbl.text = "HP"
	hp_lbl.add_theme_font_size_override("font_size", 11)
	hp_lbl.add_theme_color_override("font_color", Color(0.8, 0.8, 0.8))
	hp_lbl.custom_minimum_size.x = 26
	hp_row.add_child(hp_lbl)

	hp_bar = ProgressBar.new()
	hp_bar.custom_minimum_size = Vector2(180, 14)
	hp_bar.max_value = 100
	hp_bar.value = 100
	hp_bar.show_percentage = false
	var hp_style_bg: StyleBoxFlat = StyleBoxFlat.new()
	hp_style_bg.bg_color = Color(0.0, 0.0, 0.0, 0.6)
	hp_style_bg.corner_radius_top_left = 3
	hp_style_bg.corner_radius_top_right = 3
	hp_style_bg.corner_radius_bottom_left = 3
	hp_style_bg.corner_radius_bottom_right = 3
	hp_bar.add_theme_stylebox_override("background", hp_style_bg)
	var hp_style_fill: StyleBoxFlat = StyleBoxFlat.new()
	hp_style_fill.bg_color = Color(0.17, 0.73, 0.17)
	hp_style_fill.corner_radius_top_left = 3
	hp_style_fill.corner_radius_top_right = 3
	hp_style_fill.corner_radius_bottom_left = 3
	hp_style_fill.corner_radius_bottom_right = 3
	hp_bar.add_theme_stylebox_override("fill", hp_style_fill)
	hp_row.add_child(hp_bar)

	hp_text_label = Label.new()
	hp_text_label.text = "120/120"
	hp_text_label.add_theme_font_size_override("font_size", 11)
	hp_text_label.add_theme_color_override("font_color", Color(0.73, 0.73, 0.73))
	hp_row.add_child(hp_text_label)

	# MP bar
	var mp_row: HBoxContainer = HBoxContainer.new()
	mp_row.add_theme_constant_override("separation", 8)
	vbox.add_child(mp_row)

	var mp_lbl: Label = Label.new()
	mp_lbl.text = "MP"
	mp_lbl.add_theme_font_size_override("font_size", 11)
	mp_lbl.add_theme_color_override("font_color", Color(0.8, 0.8, 0.8))
	mp_lbl.custom_minimum_size.x = 26
	mp_row.add_child(mp_lbl)

	mp_bar = ProgressBar.new()
	mp_bar.custom_minimum_size = Vector2(180, 14)
	mp_bar.max_value = 100
	mp_bar.value = 100
	mp_bar.show_percentage = false
	var mp_style_bg: StyleBoxFlat = StyleBoxFlat.new()
	mp_style_bg.bg_color = Color(0.0, 0.0, 0.0, 0.6)
	mp_style_bg.corner_radius_top_left = 3
	mp_style_bg.corner_radius_top_right = 3
	mp_style_bg.corner_radius_bottom_left = 3
	mp_style_bg.corner_radius_bottom_right = 3
	mp_bar.add_theme_stylebox_override("background", mp_style_bg)
	var mp_style_fill: StyleBoxFlat = StyleBoxFlat.new()
	mp_style_fill.bg_color = Color(0.19, 0.47, 0.84)
	mp_style_fill.corner_radius_top_left = 3
	mp_style_fill.corner_radius_top_right = 3
	mp_style_fill.corner_radius_bottom_left = 3
	mp_style_fill.corner_radius_bottom_right = 3
	mp_bar.add_theme_stylebox_override("fill", mp_style_fill)
	mp_row.add_child(mp_bar)

	mp_text_label = Label.new()
	mp_text_label.text = "100/100"
	mp_text_label.add_theme_font_size_override("font_size", 11)
	mp_text_label.add_theme_color_override("font_color", Color(0.73, 0.73, 0.73))
	mp_row.add_child(mp_text_label)


# ─── Bottom EXP Bar (centered above skill slots) ─────────────────────────────
func _build_exp_bar() -> void:
	var container: PanelContainer = PanelContainer.new()
	container.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	container.anchor_top = 1.0
	container.offset_top = -130 - _safe_pad_bottom
	container.offset_bottom = -108 - _safe_pad_bottom
	container.offset_left = 350 + _safe_pad_left
	container.offset_right = -350 - _safe_pad_right
	var style: StyleBoxFlat = StyleBoxFlat.new()
	style.bg_color = Color(0.08, 0.09, 0.16, 0.75)
	style.border_color = Color(0.2, 0.27, 0.4)
	style.set_border_width_all(1)
	style.corner_radius_top_left = 4
	style.corner_radius_top_right = 4
	style.corner_radius_bottom_left = 4
	style.corner_radius_bottom_right = 4
	style.content_margin_left = 10
	style.content_margin_right = 10
	style.content_margin_top = 3
	style.content_margin_bottom = 3
	container.add_theme_stylebox_override("panel", style)
	hud.add_child(container)

	var hbox: HBoxContainer = HBoxContainer.new()
	hbox.add_theme_constant_override("separation", 8)
	container.add_child(hbox)

	var exp_lbl: Label = Label.new()
	exp_lbl.text = "EXP"
	exp_lbl.add_theme_font_size_override("font_size", 10)
	exp_lbl.add_theme_color_override("font_color", Color(0.53, 0.73, 1.0))
	hbox.add_child(exp_lbl)

	exp_bar = ProgressBar.new()
	exp_bar.custom_minimum_size = Vector2(280, 8)
	exp_bar.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	exp_bar.max_value = 100
	exp_bar.value = 0
	exp_bar.show_percentage = false
	var exp_bg: StyleBoxFlat = StyleBoxFlat.new()
	exp_bg.bg_color = Color(0.0, 0.0, 0.0, 0.5)
	exp_bg.corner_radius_top_left = 2
	exp_bg.corner_radius_top_right = 2
	exp_bg.corner_radius_bottom_left = 2
	exp_bg.corner_radius_bottom_right = 2
	exp_bar.add_theme_stylebox_override("background", exp_bg)
	var exp_fill: StyleBoxFlat = StyleBoxFlat.new()
	exp_fill.bg_color = Color(0.27, 0.67, 1.0)
	exp_fill.corner_radius_top_left = 2
	exp_fill.corner_radius_top_right = 2
	exp_fill.corner_radius_bottom_left = 2
	exp_fill.corner_radius_bottom_right = 2
	exp_bar.add_theme_stylebox_override("fill", exp_fill)
	hbox.add_child(exp_bar)

	exp_text_label = Label.new()
	exp_text_label.text = "0/50"
	exp_text_label.add_theme_font_size_override("font_size", 10)
	exp_text_label.add_theme_color_override("font_color", Color(0.53, 0.73, 1.0))
	exp_text_label.custom_minimum_size.x = 60
	exp_text_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	hbox.add_child(exp_text_label)


# ─── Skill Slots (bottom center, matches web #skill-slots-container) ─────────
func _build_skill_slots() -> void:
	var container: HBoxContainer = HBoxContainer.new()
	container.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	container.anchor_top = 1.0
	var center_shift_x := (_safe_pad_left - _safe_pad_right) * 0.5
	container.offset_top = -96 - _safe_pad_bottom
	container.offset_bottom = -20 - _safe_pad_bottom
	container.offset_left = -260 + center_shift_x
	container.offset_right = 260 + center_shift_x
	container.add_theme_constant_override("separation", 8)
	container.alignment = BoxContainer.ALIGNMENT_CENTER
	hud.add_child(container)

	# 4 skill slots (keys 1-4) + heal slot (Q)
	for i: int in range(4):
		_add_skill_slot_btn(container, i, str(i + 1))
	_add_skill_slot_btn(container, -1, "Q")  # Heal slot

func _add_skill_slot_btn(parent: HBoxContainer, slot_idx: int, key_label: String) -> void:
	var btn: Button = Button.new()
	btn.custom_minimum_size = Vector2(72, 72)

	var btn_style: StyleBoxFlat = StyleBoxFlat.new()
	btn_style.bg_color = Color(0.12, 0.12, 0.2, 0.7)
	btn_style.border_color = Color(0.39, 0.39, 0.55, 0.4)
	btn_style.set_border_width_all(2)
	btn_style.corner_radius_top_left = 4
	btn_style.corner_radius_top_right = 4
	btn_style.corner_radius_bottom_left = 4
	btn_style.corner_radius_bottom_right = 4
	btn.add_theme_stylebox_override("normal", btn_style)

	var btn_hover: StyleBoxFlat = btn_style.duplicate()
	btn_hover.border_color = Color(0.78, 0.63, 0.2, 0.6)
	btn_hover.bg_color = Color(0.16, 0.16, 0.24, 0.8)
	btn.add_theme_stylebox_override("hover", btn_hover)

	var btn_disabled: StyleBoxFlat = btn_style.duplicate()
	btn_disabled.bg_color = Color(0.08, 0.08, 0.12, 0.7)
	btn_disabled.border_color = Color(0.25, 0.25, 0.35, 0.3)
	btn.add_theme_stylebox_override("disabled", btn_disabled)

	# Heal slot has red border
	if slot_idx == -1:
		btn_style.border_color = Color(0.86, 0.24, 0.24, 0.5)
		btn_style.bg_color = Color(0.24, 0.08, 0.08, 0.5)
		btn.add_theme_stylebox_override("normal", btn_style)

	btn.text = key_label
	btn.add_theme_font_size_override("font_size", 11)
	btn.add_theme_color_override("font_color", Color(0.85, 0.85, 0.85))
	btn.add_theme_color_override("font_disabled_color", Color(0.4, 0.4, 0.4))
	var captured_idx: int = slot_idx
	btn.pressed.connect(func() -> void: _use_skill_slot(captured_idx))
	parent.add_child(btn)
	skill_buttons[slot_idx] = btn

func _build_skill_choice_panel() -> void:
	skill_choice_panel = PanelContainer.new()
	skill_choice_panel.set_anchors_preset(Control.PRESET_CENTER)
	skill_choice_panel.offset_left = -280
	skill_choice_panel.offset_right = 280
	skill_choice_panel.offset_top = -180
	skill_choice_panel.offset_bottom = 180
	skill_choice_panel.visible = false
	var style: StyleBoxFlat = StyleBoxFlat.new()
	style.bg_color = Color(0.06, 0.07, 0.11, 0.96)
	style.border_color = Color(0.49, 0.75, 1.0, 0.45)
	style.set_border_width_all(2)
	style.corner_radius_top_left = 6
	style.corner_radius_top_right = 6
	style.corner_radius_bottom_left = 6
	style.corner_radius_bottom_right = 6
	style.content_margin_left = 16
	style.content_margin_right = 16
	style.content_margin_top = 12
	style.content_margin_bottom = 12
	skill_choice_panel.add_theme_stylebox_override("panel", style)
	hud.add_child(skill_choice_panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 10)
	skill_choice_panel.add_child(vbox)

	# Header
	var header: Label = Label.new()
	header.text = "Choose a Skill"
	header.name = "SkillChoiceHeader"
	header.add_theme_font_size_override("font_size", 18)
	header.add_theme_color_override("font_color", Color(0.92, 0.97, 1.0))
	header.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vbox.add_child(header)

	var subtitle: Label = Label.new()
	subtitle.text = "Select a technique for Rosa"
	subtitle.add_theme_font_size_override("font_size", 12)
	subtitle.add_theme_color_override("font_color", Color(0.78, 0.83, 0.9))
	subtitle.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	vbox.add_child(subtitle)

	# Skill cards
	var grid: HBoxContainer = HBoxContainer.new()
	grid.add_theme_constant_override("separation", 12)
	grid.alignment = BoxContainer.ALIGNMENT_CENTER
	grid.name = "SkillChoiceGrid"
	vbox.add_child(grid)

	for skill_id: String in SKILL_DEFS.keys():
		var def: Dictionary = SKILL_DEFS[skill_id]
		var card: Button = Button.new()
		card.custom_minimum_size = Vector2(150, 140)
		card.text = "%s\n%s\n%s\n%d MP • 10s CD" % [def.icon, def.name, def.description, def.base_mp]
		card.add_theme_font_size_override("font_size", 11)
		var card_style: StyleBoxFlat = StyleBoxFlat.new()
		card_style.bg_color = Color(0.13, 0.15, 0.21, 0.88)
		card_style.border_color = Color(0.55, 0.67, 0.82, 0.3)
		card_style.set_border_width_all(1)
		card_style.corner_radius_top_left = 6
		card_style.corner_radius_top_right = 6
		card_style.corner_radius_bottom_left = 6
		card_style.corner_radius_bottom_right = 6
		card_style.content_margin_left = 8
		card_style.content_margin_right = 8
		card_style.content_margin_top = 8
		card_style.content_margin_bottom = 8
		card.add_theme_stylebox_override("normal", card_style)
		card.add_theme_color_override("font_color", Color(0.91, 0.93, 0.96))
		var captured_id: String = skill_id
		card.pressed.connect(func() -> void: _choose_skill(captured_id))
		grid.add_child(card)


# ─── Battle Log (bottom right, matches web #battle-log) ──────────────────────
func _build_battle_log() -> void:
	battle_log_panel = PanelContainer.new()
	battle_log_panel.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	battle_log_panel.offset_top = -220 - _safe_pad_bottom
	battle_log_panel.offset_bottom = -70 - _safe_pad_bottom
	battle_log_panel.offset_left = -300 - _safe_pad_right
	battle_log_panel.offset_right = -16 - _safe_pad_right
	var style: StyleBoxFlat = StyleBoxFlat.new()
	style.bg_color = Color(0.0, 0.0, 0.0, 0.7)
	style.border_color = Color(1.0, 1.0, 1.0, 0.1)
	style.set_border_width_all(1)
	style.corner_radius_top_left = 6
	style.corner_radius_top_right = 6
	style.corner_radius_bottom_left = 6
	style.corner_radius_bottom_right = 6
	style.content_margin_left = 12
	style.content_margin_right = 12
	style.content_margin_top = 8
	style.content_margin_bottom = 8
	battle_log_panel.add_theme_stylebox_override("panel", style)
	hud.add_child(battle_log_panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 2)
	battle_log_panel.add_child(vbox)

	var title: Label = Label.new()
	title.text = "BATTLE LOG"
	title.add_theme_font_size_override("font_size", 11)
	title.add_theme_color_override("font_color", Color(0.53, 0.53, 0.53))
	vbox.add_child(title)

	log_vbox = VBoxContainer.new()
	log_vbox.add_theme_constant_override("separation", 2)
	vbox.add_child(log_vbox)


# ─── Mobile Touch Controls (D-pad + action buttons) ──────────────────────────
func _build_mobile_controls() -> void:
	# Virtual D-Pad (bottom left)
	dpad_container = Control.new()
	dpad_container.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	dpad_container.offset_left = 20 + _safe_pad_left
	dpad_container.offset_right = 200 + _safe_pad_left
	dpad_container.offset_top = -220 - _safe_pad_bottom
	dpad_container.offset_bottom = -20 - _safe_pad_bottom
	hud.add_child(dpad_container)

	# D-pad background circle
	var dpad_bg: ColorRect = ColorRect.new()
	dpad_bg.position = Vector2(10, 20)
	dpad_bg.size = Vector2(160, 160)
	dpad_bg.color = Color(0.15, 0.15, 0.2, 0.3)
	dpad_container.add_child(dpad_bg)

	# Directional buttons
	_add_dpad_button(dpad_container, "▲", Vector2(65, 10), "up")
	_add_dpad_button(dpad_container, "▼", Vector2(65, 130), "down")
	_add_dpad_button(dpad_container, "◀", Vector2(10, 70), "left")
	_add_dpad_button(dpad_container, "▶", Vector2(120, 70), "right")

	# Mobile action buttons (right side)
	mobile_action_container = VBoxContainer.new()
	mobile_action_container.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	mobile_action_container.offset_left = -90 - _safe_pad_right
	mobile_action_container.offset_right = -16 - _safe_pad_right
	mobile_action_container.offset_top = -280 - _safe_pad_bottom
	mobile_action_container.offset_bottom = -100 - _safe_pad_bottom
	mobile_action_container.add_theme_constant_override("separation", 8)
	hud.add_child(mobile_action_container)

	_add_mobile_action_btn("⚔️", "attack", Color(0.8, 0.2, 0.2, 0.7))
	_add_mobile_action_btn("🌀", "whirlwind", Color(0.2, 0.6, 0.9, 0.7))
	_add_mobile_action_btn("⚡", "charge", Color(0.9, 0.5, 0.1, 0.7))
	_add_mobile_action_btn("🗡️", "triple", Color(0.5, 0.2, 0.8, 0.7))

func _add_dpad_button(parent: Control, icon: String, pos: Vector2, dir: String) -> void:
	var btn: Button = Button.new()
	btn.text = icon
	btn.position = pos
	btn.custom_minimum_size = Vector2(56, 56)
	btn.size = Vector2(56, 56)
	btn.add_theme_font_size_override("font_size", 22)
	var style: StyleBoxFlat = StyleBoxFlat.new()
	style.bg_color = Color(0.2, 0.25, 0.35, 0.6)
	style.corner_radius_top_left = 28
	style.corner_radius_top_right = 28
	style.corner_radius_bottom_left = 28
	style.corner_radius_bottom_right = 28
	style.border_color = Color(0.4, 0.5, 0.7, 0.4)
	style.set_border_width_all(2)
	btn.add_theme_stylebox_override("normal", style)
	btn.add_theme_color_override("font_color", Color(0.9, 0.9, 0.9, 0.8))
	btn.button_down.connect(func() -> void: _dpad_pressed(dir))
	btn.button_up.connect(func() -> void: _dpad_released(dir))
	parent.add_child(btn)

func _add_mobile_action_btn(icon: String, action: String, color: Color) -> void:
	var btn: Button = Button.new()
	btn.text = icon
	btn.custom_minimum_size = Vector2(64, 64)
	btn.add_theme_font_size_override("font_size", 24)
	var style: StyleBoxFlat = StyleBoxFlat.new()
	style.bg_color = color
	style.corner_radius_top_left = 32
	style.corner_radius_top_right = 32
	style.corner_radius_bottom_left = 32
	style.corner_radius_bottom_right = 32
	style.border_color = Color(1.0, 1.0, 1.0, 0.3)
	style.set_border_width_all(2)
	btn.add_theme_stylebox_override("normal", style)
	btn.add_theme_color_override("font_color", Color.WHITE)
	btn.pressed.connect(func() -> void: _mobile_action(action))
	mobile_action_container.add_child(btn)

func _dpad_pressed(dir: String) -> void:
	if dir == "up":
		touch_direction.y = -1.0
	elif dir == "down":
		touch_direction.y = 1.0
	elif dir == "left":
		touch_direction.x = -1.0
	elif dir == "right":
		touch_direction.x = 1.0

func _dpad_released(dir: String) -> void:
	if dir == "up" and touch_direction.y < 0:
		touch_direction.y = 0.0
	elif dir == "down" and touch_direction.y > 0:
		touch_direction.y = 0.0
	elif dir == "left" and touch_direction.x < 0:
		touch_direction.x = 0.0
	elif dir == "right" and touch_direction.x > 0:
		touch_direction.x = 0.0

func _mobile_action(action: String) -> void:
	if action == "attack":
		# Force an attack on nearest enemy (no-op in auto mode, useful for manual later)
		pass
	elif action == "whirlwind":
		_use_skill("whirlwind")
	elif action == "charge":
		_use_skill("charge")
	elif action == "triple":
		_use_skill("triple_slash")


# ─── Chat Box (bottom left, matches web #chat-box) ───────────────────────────
func _build_chat() -> void:
	chat_panel = PanelContainer.new()
	chat_panel.set_anchors_preset(Control.PRESET_BOTTOM_LEFT)
	chat_panel.offset_left = 16 + _safe_pad_left
	chat_panel.offset_right = 280 + _safe_pad_left
	chat_panel.offset_top = -400 - _safe_pad_bottom
	chat_panel.offset_bottom = -230 - _safe_pad_bottom
	var style: StyleBoxFlat = StyleBoxFlat.new()
	style.bg_color = Color(0.0, 0.0, 0.0, 0.75)
	style.border_color = Color(0.39, 0.63, 1.0, 0.25)
	style.set_border_width_all(1)
	style.corner_radius_top_left = 6
	style.corner_radius_top_right = 6
	style.corner_radius_bottom_left = 6
	style.corner_radius_bottom_right = 6
	style.content_margin_left = 10
	style.content_margin_right = 10
	style.content_margin_top = 6
	style.content_margin_bottom = 6
	chat_panel.add_theme_stylebox_override("panel", style)
	chat_panel.visible = chat_visible
	hud.add_child(chat_panel)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 4)
	chat_panel.add_child(vbox)

	# Header
	var header: Label = Label.new()
	header.text = "GLOBAL CHAT"
	header.add_theme_font_size_override("font_size", 11)
	header.add_theme_color_override("font_color", Color(0.67, 0.8, 1.0))
	vbox.add_child(header)

	# Messages scroll area
	var scroll: ScrollContainer = ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.custom_minimum_size.y = 90
	vbox.add_child(scroll)

	chat_messages_vbox = VBoxContainer.new()
	chat_messages_vbox.add_theme_constant_override("separation", 2)
	chat_messages_vbox.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(chat_messages_vbox)

	# Add some default messages
	_add_chat_message("System", "Welcome to Himeco Quest!")
	_add_chat_message("System", "Type a message and press Enter.")

	# Input row
	var input_row: HBoxContainer = HBoxContainer.new()
	input_row.add_theme_constant_override("separation", 4)
	vbox.add_child(input_row)

	chat_input = LineEdit.new()
	chat_input.placeholder_text = "Say something..."
	chat_input.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	# Mobile-friendly field sizing
	chat_input.custom_minimum_size.y = 40
	chat_input.add_theme_font_size_override("font_size", 14)
	chat_input.max_length = 120
	chat_input.clear_button_enabled = true
	var input_style: StyleBoxFlat = StyleBoxFlat.new()
	input_style.bg_color = Color(0.04, 0.05, 0.09, 0.85)
	input_style.border_color = Color(0.39, 0.63, 1.0, 0.22)
	input_style.set_border_width_all(1)
	input_style.corner_radius_top_left = 8
	input_style.corner_radius_top_right = 8
	input_style.corner_radius_bottom_left = 8
	input_style.corner_radius_bottom_right = 8
	input_style.content_margin_left = 12
	input_style.content_margin_right = 12
	chat_input.add_theme_stylebox_override("normal", input_style)
	var input_focus: StyleBoxFlat = input_style.duplicate()
	input_focus.border_color = Color(0.53, 0.87, 1.0, 0.75)
	input_focus.set_border_width_all(2)
	chat_input.add_theme_stylebox_override("focus", input_focus)
	chat_input.add_theme_color_override("font_color", Color(0.88, 0.91, 1.0))
	chat_input.add_theme_color_override("font_placeholder_color", Color(0.4, 0.47, 0.67))
	chat_input.text_submitted.connect(_on_chat_submitted)
	input_row.add_child(chat_input)

	var send_btn: Button = Button.new()
	send_btn.text = "Send"
	send_btn.custom_minimum_size = Vector2(72, 40)
	send_btn.add_theme_font_size_override("font_size", 13)
	var send_style: StyleBoxFlat = StyleBoxFlat.new()
	send_style.bg_color = Color(0.24, 0.35, 0.63, 0.75)
	send_style.border_color = Color(0.53, 0.87, 1.0, 0.25)
	send_style.set_border_width_all(1)
	send_style.corner_radius_top_left = 8
	send_style.corner_radius_top_right = 8
	send_style.corner_radius_bottom_left = 8
	send_style.corner_radius_bottom_right = 8
	send_btn.add_theme_stylebox_override("normal", send_style)
	var send_hover: StyleBoxFlat = send_style.duplicate()
	send_hover.bg_color = Color(0.28, 0.41, 0.72, 0.85)
	send_hover.border_color = Color(0.53, 0.87, 1.0, 0.4)
	send_btn.add_theme_stylebox_override("hover", send_hover)
	send_btn.add_theme_color_override("font_color", Color(0.88, 0.93, 1.0))
	send_btn.pressed.connect(func() -> void: _on_chat_submitted(chat_input.text))
	input_row.add_child(send_btn)

func _build_chat_toggle_button() -> void:
	# Small toggle button near the center-bottom area (where skill slots used to be).
	var container: HBoxContainer = HBoxContainer.new()
	container.set_anchors_preset(Control.PRESET_CENTER_BOTTOM)
	container.anchor_top = 1.0
	var center_shift_x := (_safe_pad_left - _safe_pad_right) * 0.5
	container.offset_top = -96 - _safe_pad_bottom
	container.offset_bottom = -20 - _safe_pad_bottom
	container.offset_left = -260 + center_shift_x
	container.offset_right = 260 + center_shift_x
	container.alignment = BoxContainer.ALIGNMENT_CENTER
	hud.add_child(container)

	chat_toggle_btn = Button.new()
	chat_toggle_btn.text = "✕ Chat" if chat_visible else "💬 Chat"
	_apply_mobile_button_theme(
		chat_toggle_btn,
		Color(0.1, 0.12, 0.2, 0.72),
		Color(0.39, 0.63, 1.0, 0.28),
		Color(0.88, 0.93, 1.0),
		14,
		Vector2(140, 44)
	)
	chat_toggle_btn.pressed.connect(_toggle_chat)
	container.add_child(chat_toggle_btn)

func _toggle_chat() -> void:
	chat_visible = !chat_visible
	if chat_panel:
		chat_panel.visible = chat_visible
	if chat_input:
		# Prevent hidden UI from intercepting input/focus.
		chat_input.editable = chat_visible
	if chat_toggle_btn:
		chat_toggle_btn.text = "✕ Chat" if chat_visible else "💬 Chat"

func _on_chat_submitted(text: String) -> void:
	if text.strip_edges().is_empty():
		return
	_add_chat_message("Rosa", text.strip_edges())
	chat_input.text = ""

	# Simple bot responses for offline play
	var lower: String = text.to_lower()
	if "hello" in lower or "hi" in lower:
		_add_chat_message("Milo", "Hey Rosa! Good luck out there!")
	elif "help" in lower:
		_add_chat_message("System", "WASD=move, E=interact, I=inventory, T=town")
	elif "wave" in lower:
		_add_chat_message("Luka", "You're on wave %d, keep going!" % wave)

func _add_chat_message(sender: String, text: String) -> void:
	chat_history.append("%s: %s" % [sender, text])
	if chat_history.size() > CHAT_MAX:
		chat_history.remove_at(0)

	# Rebuild chat messages
	for child: Node in chat_messages_vbox.get_children():
		child.queue_free()
	for msg: String in chat_history:
		var lbl: Label = Label.new()
		lbl.text = msg
		lbl.add_theme_font_size_override("font_size", 11)
		lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		# Colour based on sender
		if msg.begins_with("System:"):
			lbl.add_theme_color_override("font_color", Color(0.53, 0.67, 1.0))
		elif msg.begins_with("Rosa:"):
			lbl.add_theme_color_override("font_color", Color(1.0, 0.6, 0.75))
		else:
			lbl.add_theme_color_override("font_color", Color(0.75, 0.82, 1.0))
		chat_messages_vbox.add_child(lbl)


# ─── Right Buttons (Inventory, Town) ─────────────────────────────────────────

func _build_right_buttons() -> void:
	var container: HBoxContainer = HBoxContainer.new()
	container.set_anchors_preset(Control.PRESET_BOTTOM_RIGHT)
	container.offset_top = -56 - _safe_pad_bottom
	container.offset_bottom = -16 - _safe_pad_bottom
	container.offset_left = -280 - _safe_pad_right
	container.offset_right = -16 - _safe_pad_right
	container.add_theme_constant_override("separation", 10)
	container.alignment = BoxContainer.ALIGNMENT_END
	hud.add_child(container)

	var inv_btn: Button = Button.new()
	inv_btn.text = "🎒 Inventory"
	_apply_mobile_button_theme(
		inv_btn,
		Color(0.31, 0.24, 0.12, 0.82),
		Color(0.78, 0.63, 0.2, 0.40),
		Color(0.93, 0.87, 0.53),
		13,
		Vector2(140, 40)
	)
	inv_btn.pressed.connect(_toggle_inventory)
	container.add_child(inv_btn)

	town_btn = Button.new()
	town_btn.text = "🏘️ Town"
	_apply_mobile_button_theme(
		town_btn,
		Color(0.16, 0.31, 0.24, 0.82),
		Color(0.39, 0.78, 0.55, 0.40),
		Color(0.53, 0.87, 0.67),
		13,
		Vector2(120, 40)
	)
	town_btn.pressed.connect(_toggle_town)
	container.add_child(town_btn)

	_build_inventory_window()
	_build_shop_window()
	_init_town_npcs()


# ─── Inventory Window ─────────────────────────────────────────────────────────
func _make_panel_style(bg: Color, border: Color, border_width: int = 1, radius: int = 4, margin: int = 0) -> StyleBoxFlat:
	var style: StyleBoxFlat = StyleBoxFlat.new()
	style.bg_color = bg
	style.border_color = border
	style.set_border_width_all(border_width)
	style.corner_radius_top_left = radius
	style.corner_radius_top_right = radius
	style.corner_radius_bottom_left = radius
	style.corner_radius_bottom_right = radius
	style.content_margin_left = margin
	style.content_margin_right = margin
	style.content_margin_top = margin
	style.content_margin_bottom = margin
	return style

func _equipment_slot_icon(slot_name: String) -> String:
	if slot_name == "weapon":
		return "⚔️"
	if slot_name == "armor":
		return "🛡️"
	if slot_name == "accessory":
		return "💍"
	return "□"

func _item_icon(item: Dictionary) -> String:
	if item.has("icon"):
		return str(item.icon)
	if item.get("type", "") == "weapon":
		return "⚔️"
	if item.get("type", "") == "armor":
		return "🛡️"
	if item.get("type", "") == "accessory":
		return "💍"
	if item.get("type", "") == "consumable":
		return "🧪"
	return "◆"

func _item_stat_text(item: Dictionary) -> String:
	var parts: Array[String] = []
	var atk: int = int(item.get("attack", 0))
	var defence: int = int(item.get("defence", 0))
	if atk > 0:
		parts.append("+%d ATK" % atk)
	if defence > 0:
		parts.append("+%d DEF" % defence)
	if item.has("stat") and item.has("value"):
		parts.append("+%d %s" % [int(item.value), str(item.stat)])
	if parts.is_empty():
		return str(item.get("type", "Item")).capitalize()
	var text: String = ""
	for i: int in range(parts.size()):
		if i > 0:
			text += "  "
		text += parts[i]
	return text

func _apply_inventory_slot_button_theme(btn: Button, filled: bool = false, accent: Color = Color(0.78, 0.63, 0.2, 0.4)) -> void:
	var normal_bg: Color = Color(0.16, 0.16, 0.24, 0.72) if filled else Color(0.12, 0.12, 0.20, 0.62)
	var normal: StyleBoxFlat = _make_panel_style(normal_bg, Color(0.39, 0.39, 0.55, 0.32), 1, 3, 4)
	var hover: StyleBoxFlat = normal.duplicate()
	hover.bg_color = Color(0.20, 0.20, 0.30, 0.82)
	hover.border_color = accent
	var pressed: StyleBoxFlat = hover.duplicate()
	pressed.bg_color = Color(0.25, 0.22, 0.16, 0.88)
	btn.add_theme_stylebox_override("normal", normal)
	btn.add_theme_stylebox_override("hover", hover)
	btn.add_theme_stylebox_override("pressed", pressed)
	btn.add_theme_font_size_override("font_size", 9)
	btn.add_theme_color_override("font_color", Color(0.88, 0.88, 0.88) if filled else Color(0.30, 0.30, 0.34))
	btn.add_theme_color_override("font_hover_color", Color(1.0, 0.96, 0.78))

func _build_inventory_window() -> void:
	inv_window = PanelContainer.new()
	inv_window.set_anchors_preset(Control.PRESET_CENTER)
	inv_window.offset_left = -360
	inv_window.offset_right = 360
	inv_window.offset_top = -300
	inv_window.offset_bottom = 300
	inv_window.visible = false
	var style: StyleBoxFlat = _make_panel_style(Color(0.06, 0.06, 0.12, 0.96), Color(0.78, 0.63, 0.2, 0.42), 2, 8, 0)
	inv_window.add_theme_stylebox_override("panel", style)
	hud.add_child(inv_window)

	var main_vbox: VBoxContainer = VBoxContainer.new()
	main_vbox.add_theme_constant_override("separation", 0)
	inv_window.add_child(main_vbox)

	# Header
	var header: HBoxContainer = HBoxContainer.new()
	header.add_theme_constant_override("separation", 8)
	header.add_theme_stylebox_override("panel", _make_panel_style(Color(0.16, 0.12, 0.06, 0.84), Color(0.78, 0.63, 0.2, 0.22), 1, 7, 10))
	main_vbox.add_child(header)
	var title: Label = Label.new()
	title.text = "Inventory & Equipment"
	title.add_theme_font_size_override("font_size", 15)
	title.add_theme_color_override("font_color", Color(0.93, 0.87, 0.53))
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(title)
	var close_btn: Button = Button.new()
	close_btn.text = "✕"
	_apply_mobile_button_theme(
		close_btn,
		Color(0.3, 0.12, 0.12, 0.82),
		Color(0.82, 0.35, 0.35, 0.40),
		Color(0.97, 0.82, 0.82),
		16,
		Vector2(44, 36)
	)
	close_btn.pressed.connect(_toggle_inventory)
	header.add_child(close_btn)

	var body: HBoxContainer = HBoxContainer.new()
	body.add_theme_constant_override("separation", 16)
	body.add_theme_stylebox_override("panel", _make_panel_style(Color(0.04, 0.04, 0.08, 0.0), Color(0, 0, 0, 0), 0, 0, 14))
	main_vbox.add_child(body)

	var equip_panel: VBoxContainer = VBoxContainer.new()
	equip_panel.custom_minimum_size = Vector2(300, 0)
	equip_panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
	equip_panel.add_theme_constant_override("separation", 8)
	body.add_child(equip_panel)

	var equip_title: Label = Label.new()
	equip_title.text = "EQUIPMENT"
	equip_title.add_theme_font_size_override("font_size", 12)
	equip_title.add_theme_color_override("font_color", Color(0.67, 0.6, 0.27))
	equip_panel.add_child(equip_title)

	var equip_layout: VBoxContainer = VBoxContainer.new()
	equip_layout.add_theme_constant_override("separation", 8)
	equip_layout.alignment = BoxContainer.ALIGNMENT_CENTER
	equip_panel.add_child(equip_layout)

	for slot_name: String in ["weapon"]:
		var top_slot: Button = _create_equipment_slot_button(slot_name)
		top_slot.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		equip_layout.add_child(top_slot)

	var equip_middle: HBoxContainer = HBoxContainer.new()
	equip_middle.add_theme_constant_override("separation", 10)
	equip_middle.alignment = BoxContainer.ALIGNMENT_CENTER
	equip_layout.add_child(equip_middle)

	var left_col: VBoxContainer = VBoxContainer.new()
	left_col.add_theme_constant_override("separation", 8)
	equip_middle.add_child(left_col)
	left_col.add_child(_create_equipment_slot_button("armor"))

	var character_card: PanelContainer = PanelContainer.new()
	character_card.custom_minimum_size = Vector2(128, 206)
	character_card.add_theme_stylebox_override("panel", _make_panel_style(Color(0.08, 0.08, 0.16, 0.58), Color(0.39, 0.39, 0.55, 0.22), 1, 4, 8))
	equip_middle.add_child(character_card)
	var char_vbox: VBoxContainer = VBoxContainer.new()
	char_vbox.alignment = BoxContainer.ALIGNMENT_CENTER
	char_vbox.add_theme_constant_override("separation", 8)
	character_card.add_child(char_vbox)
	var char_icon: Label = Label.new()
	char_icon.text = "⚔️\nRosa\n▰"
	char_icon.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	char_icon.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	char_icon.add_theme_font_size_override("font_size", 26)
	char_icon.add_theme_color_override("font_color", Color(0.96, 0.76, 0.88))
	char_vbox.add_child(char_icon)
	var char_stats: Label = Label.new()
	char_stats.name = "CharacterStatsLabel"
	char_stats.text = "Lv. 1"
	char_stats.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	char_stats.add_theme_font_size_override("font_size", 11)
	char_stats.add_theme_color_override("font_color", Color(0.68, 0.74, 0.82))
	char_vbox.add_child(char_stats)

	var right_col: VBoxContainer = VBoxContainer.new()
	right_col.add_theme_constant_override("separation", 8)
	equip_middle.add_child(right_col)
	right_col.add_child(_create_equipment_slot_button("accessory"))

	var controls_row: HBoxContainer = HBoxContainer.new()
	controls_row.add_theme_constant_override("separation", 8)
	equip_panel.add_child(controls_row)

	var equip_btn: Button = Button.new()
	equip_btn.text = "⚔️ Auto-Equip Best"
	equip_btn.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_apply_mobile_button_theme(
		equip_btn,
		Color(0.2, 0.2, 0.33, 0.82),
		Color(0.49, 0.65, 0.95, 0.40),
		Color(0.86, 0.90, 1.0),
		12,
		Vector2(0, 40)
	)
	equip_btn.pressed.connect(_auto_equip_best)
	controls_row.add_child(equip_btn)

	var right_panel: VBoxContainer = VBoxContainer.new()
	right_panel.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	right_panel.size_flags_vertical = Control.SIZE_EXPAND_FILL
	right_panel.add_theme_constant_override("separation", 10)
	body.add_child(right_panel)

	var bag_header: HBoxContainer = HBoxContainer.new()
	right_panel.add_child(bag_header)
	var bag_title: Label = Label.new()
	bag_title.text = "BAG  %d SLOTS" % INVENTORY_MAX
	bag_title.add_theme_font_size_override("font_size", 12)
	bag_title.add_theme_color_override("font_color", Color(0.67, 0.6, 0.27))
	bag_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bag_header.add_child(bag_title)
	var gold_lbl: Label = Label.new()
	gold_lbl.text = "💰 0"
	gold_lbl.add_theme_font_size_override("font_size", 12)
	gold_lbl.add_theme_color_override("font_color", Color(1.0, 0.84, 0.0))
	gold_lbl.name = "GoldLabel"
	bag_header.add_child(gold_lbl)

	inv_grid = GridContainer.new()
	inv_grid.columns = 8
	inv_grid.add_theme_constant_override("h_separation", 4)
	inv_grid.add_theme_constant_override("v_separation", 4)
	right_panel.add_child(inv_grid)

	# Stats section
	var stats_title: Label = Label.new()
	stats_title.text = "STATS"
	stats_title.add_theme_font_size_override("font_size", 12)
	stats_title.add_theme_color_override("font_color", Color(0.67, 0.6, 0.27))
	right_panel.add_child(stats_title)

	inv_stats_label = Label.new()
	inv_stats_label.add_theme_font_size_override("font_size", 11)
	inv_stats_label.add_theme_color_override("font_color", Color(0.8, 0.8, 0.8))
	inv_stats_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	inv_stats_label.add_theme_stylebox_override("normal", _make_panel_style(Color(0.08, 0.09, 0.15, 0.68), Color(0.39, 0.39, 0.55, 0.24), 1, 4, 8))
	right_panel.add_child(inv_stats_label)

func _create_equipment_slot_button(slot_name: String) -> Button:
	var slot_btn: Button = Button.new()
	slot_btn.custom_minimum_size = Vector2(86, 58)
	slot_btn.text = "%s\n%s" % [_equipment_slot_icon(slot_name), slot_name.capitalize()]
	_apply_inventory_slot_button_theme(slot_btn, false, Color(0.78, 0.63, 0.2, 0.5))
	slot_btn.add_theme_font_size_override("font_size", 10)
	slot_btn.tooltip_text = "Equipped %s" % slot_name
	inv_equip_labels[slot_name] = slot_btn
	return slot_btn

func _toggle_inventory() -> void:
	inv_visible = not inv_visible
	inv_window.visible = inv_visible
	if inv_visible:
		_refresh_inventory_ui()

func _refresh_inventory_ui() -> void:
	# Equipment slots
	for slot_name: String in ["weapon", "armor", "accessory"]:
		var btn: Button = inv_equip_labels[slot_name]
		if equipment[slot_name] != null:
			var item: Dictionary = equipment[slot_name]
			btn.text = "%s\n%s\n%s" % [_item_icon(item), str(item.get("name", "Item")).substr(0, 14), _item_stat_text(item)]
			_apply_inventory_slot_button_theme(btn, true, Color(0.78, 0.63, 0.2, 0.58))
			btn.add_theme_color_override("font_color", Color(0.93, 0.87, 0.53))
		else:
			btn.text = "%s\n%s\nEmpty" % [_equipment_slot_icon(slot_name), slot_name.capitalize()]
			_apply_inventory_slot_button_theme(btn, false, Color(0.78, 0.63, 0.2, 0.5))
			btn.add_theme_color_override("font_color", Color(0.50, 0.50, 0.55))

	# Gold
	var gold_node: Label = inv_window.find_child("GoldLabel", true, false) as Label
	if gold_node:
		gold_node.text = "💰 %d" % hero.gold
	var char_stats: Label = inv_window.find_child("CharacterStatsLabel", true, false) as Label
	if char_stats:
		char_stats.text = "Lv. %d  HP %d/%d" % [hero.level, hero.hp, hero.max_hp]

	# Clear and rebuild bag grid
	for child: Node in inv_grid.get_children():
		child.queue_free()

	for i: int in range(INVENTORY_MAX):
		var slot_btn: Button = Button.new()
		slot_btn.custom_minimum_size = Vector2(48, 48)
		if i < inventory.size():
			var item: Dictionary = inventory[i]
			var item_name: String = str(item.get("name", "Item"))
			var short_name: String = item_name.substr(0, mini(item_name.length(), 9))
			slot_btn.text = "%s\n%s" % [_item_icon(item), short_name]
			_apply_inventory_slot_button_theme(slot_btn, true)
			slot_btn.add_theme_color_override("font_color", Color(0.87, 0.87, 0.87))
			slot_btn.tooltip_text = "%s\n%s" % [item_name, _item_stat_text(item)]
			var captured_idx: int = i
			slot_btn.pressed.connect(func() -> void: _use_inventory_item(captured_idx))
		else:
			slot_btn.text = "—"
			_apply_inventory_slot_button_theme(slot_btn, false)
		inv_grid.add_child(slot_btn)

	# Stats
	var atk_total: int = hero.attack + (equipment.weapon.get("attack", 0) if equipment.weapon != null else 0)
	var def_total: int = 5 + hero.level
	if equipment.armor != null:
		def_total += equipment.armor.get("defence", 0)
	if equipment.accessory != null:
		atk_total += equipment.accessory.get("attack", 0)
		def_total += equipment.accessory.get("defence", 0)
	inv_stats_label.text = "ATK     %d\nDEF     %d\nCRIT    %d%%\nDODGE   %d%%\nBAG     %d/%d" % [atk_total, def_total, int(hero.crit_chance * 100), int(hero.dodge_chance * 100), inventory.size(), INVENTORY_MAX]

func _use_inventory_item(index: int) -> void:
	if index < 0 or index >= inventory.size():
		return
	var item: Dictionary = inventory[index]
	var item_type: String = str(item.get("type", ""))
	if item_type == "weapon" or item_type == "armor" or item_type == "accessory":
		_equip_inventory_item(index)
	elif item_type == "consumable":
		_apply_consumable_item(item)
		inventory.remove_at(index)
	_refresh_inventory_ui()

func _equip_inventory_item(index: int) -> void:
	var item: Dictionary = inventory[index]
	var slot_name: String = str(item.get("type", ""))
	if slot_name == "armour":
		slot_name = "armor"
	if not equipment.has(slot_name):
		return
	var previous: Variant = equipment[slot_name]
	equipment[slot_name] = item
	inventory.remove_at(index)
	if previous != null and inventory.size() < INVENTORY_MAX:
		var previous_item: Dictionary = previous
		inventory.append(previous_item)
	_recalculate_equipped_defence()
	_add_log("Equipped: %s" % item.get("name", "Item"))

func _apply_consumable_item(item: Dictionary) -> void:
	var stat: String = str(item.get("stat", ""))
	var value: int = int(item.get("value", 0))
	if stat == "HP":
		hero.hp = mini(hero.max_hp, hero.hp + value)
		_add_log("%s +%d HP" % [_item_icon(item), value])
	elif stat == "MP":
		hero.mp = mini(hero.max_mp, hero.mp + value)
		_add_log("%s +%d MP" % [_item_icon(item), value])
	elif stat == "CRIT":
		hero.crit_chance = minf(0.5, hero.crit_chance + value * 0.01)
		_add_log("%s +%d%% Crit!" % [_item_icon(item), value])
	elif stat == "DODGE":
		hero.dodge_chance = minf(0.4, hero.dodge_chance + value * 0.01)
		_add_log("%s +%d%% Dodge!" % [_item_icon(item), value])


# ─── Town System ──────────────────────────────────────────────────────────────
func _init_town_npcs() -> void:
	town_npcs = [
		{"id": "weapons", "name": "Blacksmith", "icon": "⚔️", "x_ratio": 0.15, "y_ratio": 0.25, "color": Color(0.7, 0.4, 0.2)},
		{"id": "potions", "name": "Alchemist", "icon": "🧪", "x_ratio": 0.35, "y_ratio": 0.20, "color": Color(0.3, 0.7, 0.4)},
		{"id": "accessories", "name": "Jeweller", "icon": "💎", "x_ratio": 0.65, "y_ratio": 0.22, "color": Color(0.4, 0.5, 0.9)},
		{"id": "crafting", "name": "Crafter", "icon": "🔨", "x_ratio": 0.85, "y_ratio": 0.30, "color": Color(0.6, 0.5, 0.3)},
		{"id": "enchanter", "name": "Enchanter", "icon": "✨", "x_ratio": 0.50, "y_ratio": 0.60, "color": Color(0.8, 0.5, 0.9)},
		{"id": "gacha", "name": "Gem Gacha", "icon": "🎰", "x_ratio": 0.25, "y_ratio": 0.64, "color": Color(0.25, 0.72, 0.92)},
	]

func _toggle_town() -> void:
	in_town = not in_town
	if in_town:
		town_btn.text = "⚔️ Field"
		var viewport: Vector2 = get_viewport_rect().size
		town_hero_pos = Vector2(viewport.x * 0.5, viewport.y * 0.7)
		_add_log("🏘️ Entered Town")
	else:
		town_btn.text = "🏘️ Town"
		shop_visible = false
		shop_window.visible = false
		_add_log("⚔️ Back to the field!")

func _build_shop_window() -> void:
	shop_window = PanelContainer.new()
	shop_window.set_anchors_preset(Control.PRESET_CENTER)
	shop_window.offset_left = -240
	shop_window.offset_right = 240
	shop_window.offset_top = -190
	shop_window.offset_bottom = 190
	shop_window.visible = false
	var style: StyleBoxFlat = StyleBoxFlat.new()
	style.bg_color = Color(0.06, 0.1, 0.08, 0.97)
	style.border_color = Color(0.78, 0.63, 0.2, 0.4)
	style.set_border_width_all(1)
	style.corner_radius_top_left = 8
	style.corner_radius_top_right = 8
	style.corner_radius_bottom_left = 8
	style.corner_radius_bottom_right = 8
	style.content_margin_left = 14
	style.content_margin_right = 14
	style.content_margin_top = 10
	style.content_margin_bottom = 10
	shop_window.add_theme_stylebox_override("panel", style)
	hud.add_child(shop_window)

	var vbox: VBoxContainer = VBoxContainer.new()
	vbox.add_theme_constant_override("separation", 8)
	shop_window.add_child(vbox)

	var header: HBoxContainer = HBoxContainer.new()
	vbox.add_child(header)
	var shop_title: Label = Label.new()
	shop_title.text = "Shop"
	shop_title.name = "ShopTitle"
	shop_title.add_theme_font_size_override("font_size", 14)
	shop_title.add_theme_color_override("font_color", Color(0.93, 0.87, 0.53))
	shop_title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(shop_title)
	var close_btn: Button = Button.new()
	close_btn.text = "✕"
	_apply_mobile_button_theme(
		close_btn,
		Color(0.3, 0.12, 0.12, 0.82),
		Color(0.82, 0.35, 0.35, 0.40),
		Color(0.97, 0.82, 0.82),
		16,
		Vector2(44, 36)
	)
	close_btn.pressed.connect(func() -> void: shop_window.visible = false; shop_visible = false)
	header.add_child(close_btn)

	shop_items_vbox = VBoxContainer.new()
	shop_items_vbox.add_theme_constant_override("separation", 6)
	vbox.add_child(shop_items_vbox)

func _open_shop(shop_id: String) -> void:
	current_shop = shop_id
	shop_visible = true
	shop_window.visible = true

	# Update title
	var title_node: Label = shop_window.find_child("ShopTitle", true, false) as Label
	if title_node:
		for npc: Dictionary in town_npcs:
			if npc.id == shop_id:
				title_node.text = "%s %s" % [npc.icon, npc.name]
				break

	# Clear and populate items
	for child: Node in shop_items_vbox.get_children():
		child.queue_free()

	if shop_id == "gacha":
		_render_gacha_shop()
		return

	var items: Array[Dictionary] = _get_shop_items(shop_id)
	for item: Dictionary in items:
		var item_btn: Button = Button.new()
		var can_afford: bool = hero.gold >= item.price
		item_btn.text = "%s  %s  (+%d %s)  💰%d" % [item.icon, item.name, item.value, item.stat, item.price]
		_apply_mobile_button_theme(
			item_btn,
			Color(0.14, 0.20, 0.16, 0.78),
			Color(0.39, 0.78, 0.55, 0.26),
			Color(0.87, 0.87, 0.87) if can_afford else Color(0.4, 0.4, 0.4),
			11,
			Vector2(0, 38)
		)
		item_btn.add_theme_color_override("font_color", Color(0.87, 0.87, 0.87) if can_afford else Color(0.4, 0.4, 0.4))
		item_btn.disabled = not can_afford or inventory.size() >= INVENTORY_MAX
		var captured_item: Dictionary = item
		item_btn.pressed.connect(func() -> void: _buy_item(captured_item))
		shop_items_vbox.add_child(item_btn)

func _render_gacha_shop() -> void:
	var summary: Label = Label.new()
	summary.text = "Gems: %d 💎\n%d 💎 per 10-pull  •  10th pull is Epic+  •  Every 100 pulls guarantees Unique" % [gems, GACHA_PULL_COST]
	summary.add_theme_font_size_override("font_size", 12)
	summary.add_theme_color_override("font_color", Color(0.72, 0.92, 1.0))
	summary.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	shop_items_vbox.add_child(summary)

	var weapon_btn: Button = _create_gacha_button("weapon")
	shop_items_vbox.add_child(weapon_btn)

	var armor_btn: Button = _create_gacha_button("armor")
	shop_items_vbox.add_child(armor_btn)

	var pity: Label = Label.new()
	pity.text = "Weapon Pulls: %d    Armor Pulls: %d" % [int(gacha_stats.weapon_pulls), int(gacha_stats.armor_pulls)]
	pity.add_theme_font_size_override("font_size", 11)
	pity.add_theme_color_override("font_color", Color(0.6, 0.68, 0.78))
	pity.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	shop_items_vbox.add_child(pity)

func _create_gacha_button(kind: String) -> Button:
	var btn: Button = Button.new()
	var pulls: int = int(gacha_stats.weapon_pulls) if kind == "weapon" else int(gacha_stats.armor_pulls)
	var label: String = "Weapons" if kind == "weapon" else "Armors"
	var icon: String = "⚔️" if kind == "weapon" else "🛡️"
	btn.text = "%s Pull 10 %s\nCost: %d 💎  •  Pulls: %d" % [icon, label, GACHA_PULL_COST, pulls]
	var can_pull: bool = gems >= GACHA_PULL_COST and inventory.size() < INVENTORY_MAX
	_apply_mobile_button_theme(
		btn,
		Color(0.10, 0.18, 0.26, 0.86),
		Color(0.32, 0.82, 1.0, 0.48),
		Color(0.80, 0.94, 1.0) if can_pull else Color(0.42, 0.48, 0.52),
		12,
		Vector2(0, 58)
	)
	btn.disabled = not can_pull
	if gems < GACHA_PULL_COST:
		btn.tooltip_text = "Not enough Gems"
	elif inventory.size() >= INVENTORY_MAX:
		btn.tooltip_text = "Inventory full"
	var captured_kind: String = kind
	btn.pressed.connect(func() -> void: _perform_gacha_pull(captured_kind))
	return btn

func _perform_gacha_pull(kind: String) -> void:
	if gems < GACHA_PULL_COST:
		_add_log("Not enough Gems for a 10-pull!")
		return
	if inventory.size() >= INVENTORY_MAX:
		_add_log("Inventory full!")
		return

	gems -= GACHA_PULL_COST
	var stat_key: String = "weapon_pulls" if kind == "weapon" else "armor_pulls"
	var previous_pulls: int = int(gacha_stats[stat_key])
	var added: int = 0
	var best_item: Dictionary = {}

	for i: int in range(10):
		var min_tier: String = "epic" if i == 9 else "normal"
		var force_tier: String = ""
		if (previous_pulls + 10) % 100 == 0 and i == 9:
			force_tier = "unique"
		var item: Dictionary = _generate_gacha_item(kind, min_tier, force_tier)
		if best_item.is_empty() or _tier_index(str(item.tier)) > _tier_index(str(best_item.tier)):
			best_item = item
		if inventory.size() < INVENTORY_MAX:
			inventory.append(item)
			added += 1

	gacha_stats[stat_key] = previous_pulls + 10
	_add_log("💎 Gacha: %d %s added. Best: %s %s" % [added, kind, best_item.icon, best_item.name])
	for child: Node in shop_items_vbox.get_children():
		child.queue_free()
	_render_gacha_shop()
	if inv_visible:
		_refresh_inventory_ui()

func _generate_gacha_item(kind: String, min_tier: String = "normal", force_tier: String = "") -> Dictionary:
	var weapon_templates: Array[Dictionary] = [
		{"base_name": "Iron Sword", "icon": "⚔️", "value": 8},
		{"base_name": "Steel Dagger", "icon": "🗡️", "value": 6},
		{"base_name": "Battle Axe", "icon": "🪓", "value": 11},
		{"base_name": "War Mace", "icon": "🔨", "value": 10},
		{"base_name": "Longsword", "icon": "🗡️", "value": 9},
	]
	var armor_templates: Array[Dictionary] = [
		{"base_name": "Iron Helm", "icon": "🪖", "value": 5},
		{"base_name": "Chainmail", "icon": "🦺", "value": 8},
		{"base_name": "Leather Boots", "icon": "👢", "value": 4},
		{"base_name": "Plate Gauntlets", "icon": "🧤", "value": 5},
		{"base_name": "Steel Greaves", "icon": "👖", "value": 6},
	]
	var templates: Array[Dictionary] = weapon_templates if kind == "weapon" else armor_templates
	var template: Dictionary = templates[randi() % templates.size()]
	var tier: String = force_tier if force_tier != "" else _weighted_gacha_tier(min_tier)
	var value: int = maxi(1, int(round(float(template.value) * _gacha_tier_multiplier(tier))))
	var item_type: String = "weapon" if kind == "weapon" else "armor"
	var item: Dictionary = {
		"name": "%s %s" % [_gacha_tier_label(tier), template.base_name],
		"icon": template.icon,
		"type": item_type,
		"tier": tier,
		"attack": value if item_type == "weapon" else (int(value * 0.2) if _tier_index(tier) >= _tier_index("epic") else 0),
		"defence": value if item_type == "armor" else (int(value * 0.25) if _tier_index(tier) >= _tier_index("epic") else 0),
	}
	return item

func _weighted_gacha_tier(min_tier: String) -> String:
	var tiers: Array[String] = ["normal", "magic", "epic", "set", "unique", "legendary"]
	var weights: Dictionary = {"normal": 30.0, "magic": 20.0, "epic": 10.0, "set": 6.0, "unique": 3.5, "legendary": 0.5}
	var min_index: int = _tier_index(min_tier)
	var total: float = 0.0
	for tier: String in tiers:
		if _tier_index(tier) >= min_index:
			total += float(weights[tier])
	var roll: float = randf() * total
	for tier: String in tiers:
		if _tier_index(tier) >= min_index:
			roll -= float(weights[tier])
			if roll <= 0.0:
				return tier
	return "normal"

func _tier_index(tier: String) -> int:
	var tiers: Array[String] = ["normal", "magic", "epic", "set", "unique", "legendary"]
	return maxi(0, tiers.find(tier))

func _gacha_tier_multiplier(tier: String) -> float:
	if tier == "legendary":
		return 4.8
	if tier == "unique":
		return 3.4
	if tier == "set":
		return 2.6
	if tier == "epic":
		return 1.95
	if tier == "magic":
		return 1.45
	return 1.0

func _gacha_tier_label(tier: String) -> String:
	if tier == "legendary":
		return "Legendary"
	if tier == "unique":
		return "Unique"
	if tier == "set":
		return "Set"
	if tier == "epic":
		return "Epic"
	if tier == "magic":
		return "Magic"
	return "Normal"

func _get_shop_items(shop_id: String) -> Array[Dictionary]:
	var items: Array[Dictionary] = []
	if shop_id == "weapons":
		items.append({"name": "Iron Sword", "icon": "⚔️", "type": "weapon", "stat": "ATK", "value": 5, "price": 50})
		items.append({"name": "Steel Sword", "icon": "🗡️", "type": "weapon", "stat": "ATK", "value": 10, "price": 150})
		items.append({"name": "Battle Axe", "icon": "🪓", "type": "weapon", "stat": "ATK", "value": 16, "price": 320})
		items.append({"name": "Iron Shield", "icon": "🛡️", "type": "armor", "stat": "DEF", "value": 3, "price": 80})
		items.append({"name": "Chainmail", "icon": "🦺", "type": "armor", "stat": "DEF", "value": 6, "price": 150})
	elif shop_id == "potions":
		items.append({"name": "Health Potion", "icon": "❤️", "type": "consumable", "stat": "HP", "value": 30, "price": 15})
		items.append({"name": "Greater Potion", "icon": "💖", "type": "consumable", "stat": "HP", "value": 80, "price": 40})
		items.append({"name": "Mana Elixir", "icon": "💙", "type": "consumable", "stat": "MP", "value": 50, "price": 35})
	elif shop_id == "accessories":
		items.append({"name": "Silver Ring", "icon": "💍", "type": "accessory", "stat": "DEF", "value": 2, "price": 100})
		items.append({"name": "Gold Ring", "icon": "💍", "type": "accessory", "stat": "ATK", "value": 3, "price": 200})
		items.append({"name": "Amulet", "icon": "📿", "type": "accessory", "stat": "DEF", "value": 4, "price": 250})
	elif shop_id == "crafting":
		items.append({"name": "Wolf Armour", "icon": "🐺", "type": "armor", "stat": "DEF", "value": 8, "price": 280})
		items.append({"name": "Wolf Boots", "icon": "👢", "type": "armor", "stat": "DEF", "value": 4, "price": 140})
	elif shop_id == "enchanter":
		items.append({"name": "Crit Gem", "icon": "💎", "type": "consumable", "stat": "CRIT", "value": 3, "price": 200})
		items.append({"name": "Dodge Gem", "icon": "💠", "type": "consumable", "stat": "DODGE", "value": 2, "price": 180})
	return items

func _buy_item(item: Dictionary) -> void:
	if hero.gold < item.price:
		return
	if inventory.size() >= INVENTORY_MAX:
		_add_log("Inventory full!")
		return
	hero.gold -= item.price
	var new_item: Dictionary = {}
	if item.type == "weapon":
		new_item = {"name": item.name, "icon": item.icon, "type": "weapon", "attack": item.value, "defence": 0}
	elif item.type == "armor":
		new_item = {"name": item.name, "icon": item.icon, "type": "armor", "attack": 0, "defence": item.value}
	elif item.type == "accessory":
		if item.stat == "ATK":
			new_item = {"name": item.name, "icon": item.icon, "type": "accessory", "attack": item.value, "defence": 0}
		else:
			new_item = {"name": item.name, "icon": item.icon, "type": "accessory", "attack": 0, "defence": item.value}
	elif item.type == "consumable":
		_apply_consumable_item(item)
		_open_shop(current_shop)  # Refresh
		return
	if not new_item.is_empty():
		inventory.append(new_item)
		_add_log("Bought: %s" % item.name)
	_open_shop(current_shop)  # Refresh


# ─── Log Helper ──────────────────────────────────────────────────────────────
func _add_log(msg: String) -> void:
	log_messages.append(msg)
	if log_messages.size() > LOG_MAX:
		log_messages.remove_at(0)

	# Rebuild log UI
	for child: Node in log_vbox.get_children():
		child.queue_free()
	for i: int in range(log_messages.size()):
		var lbl: Label = Label.new()
		lbl.text = log_messages[i]
		lbl.add_theme_font_size_override("font_size", 11)
		# Fade older messages
		var alpha: float = 0.5 + 0.5 * (float(i) / float(maxi(1, log_messages.size() - 1)))
		lbl.add_theme_color_override("font_color", Color(0.9, 0.9, 0.9, alpha))
		log_vbox.add_child(lbl)


# ══════════════════════════════════════════════════════════════════════════════
# HUD UPDATE
# ══════════════════════════════════════════════════════════════════════════════

func _update_hud() -> void:
	# Header
	var minutes: int = int(game_time) / 60
	var seconds: int = int(game_time) % 60
	header_timer.text = "%02d:%02d" % [minutes, seconds]
	header_wave.text = "%d.%d" % [wave, wave_batch]
	header_kills.text = str(hero.kills)
	header_gold.text = str(hero.gold)
	header_gems.text = str(gems)

	# Left HUD
	name_label.text = "Rosa  Lv. %d" % hero.level
	hp_bar.max_value = hero.max_hp
	hp_bar.value = hero.hp
	hp_text_label.text = "%d/%d" % [hero.hp, hero.max_hp]
	mp_bar.max_value = hero.max_mp
	mp_bar.value = hero.mp
	mp_text_label.text = "%d/%d" % [hero.mp, hero.max_mp]

	# EXP bar
	exp_bar.max_value = hero.exp_to_next
	exp_bar.value = hero.exp
	exp_text_label.text = "%d/%d" % [hero.exp, hero.exp_to_next]

	# Skill slot buttons
	for slot_idx: int in skill_buttons.keys():
		var btn: Button = skill_buttons[slot_idx]
		if slot_idx == -1:
			# Heal slot
			if heal_slot.item != null:
				if heal_slot.cooldown > 0.0:
					btn.text = "Q\n%.1fs" % heal_slot.cooldown
					btn.disabled = true
				else:
					btn.text = "Q\n%s" % heal_slot.item.get("name", "Potion")
					btn.disabled = false
			else:
				btn.text = "Q\n—"
				btn.disabled = true
		elif slot_idx < skill_slots.size():
			var slot: Dictionary = skill_slots[slot_idx]
			if slot.item != null:
				var item: Dictionary = slot.item
				if slot.cooldown > 0.0:
					btn.text = "%d\n%.1fs" % [slot_idx + 1, slot.cooldown]
					btn.disabled = true
				elif hero.mp < item.get("mp_cost", 30):
					btn.text = "%s\n%s Lv%d\n%dMP" % [item.icon, item.name, item.get("level", 1), item.mp_cost]
					btn.disabled = true
				else:
					btn.text = "%s\n%s Lv%d\n%dMP" % [item.icon, item.name, item.get("level", 1), item.mp_cost]
					btn.disabled = false
			else:
				btn.text = "%d\n—" % (slot_idx + 1)
				btn.disabled = true


# ══════════════════════════════════════════════════════════════════════════════
# WAVE SPAWNING
# ══════════════════════════════════════════════════════════════════════════════

func _spawn_wave() -> void:
	wave_batch = 1
	enemies.clear()
	_spawn_enemy_batch()
	_add_log("Wave %d" % wave)

func _spawn_enemy_batch() -> void:
	var count: int = 5 + int(wave * 1.5)
	count = mini(count, 30)
	for i: int in range(count):
		var enemy_type: String = _pick_enemy_type()
		_spawn_single_enemy(enemy_type)
	if wave % 10 == 0 and wave_batch == 1:
		_spawn_boss()

func _pick_enemy_type() -> String:
	if wave <= 3:
		return ["mouse", "mouse", "goblin"][randi() % 3]
	elif wave <= 7:
		return ["mouse", "goblin", "wolf", "spider"][randi() % 4]
	elif wave <= 15:
		return ["wolf", "goblin", "skeleton", "spider", "wolf"][randi() % 5]
	elif wave <= 25:
		return ["skeleton", "wolf", "ogre", "wraith", "spider", "goblin"][randi() % 6]
	else:
		return ["skeleton", "ogre", "wraith", "demon", "wolf", "spider", "ogre"][randi() % 7]

func _spawn_single_enemy(type_name: String) -> void:
	var data: Dictionary = MONSTER_TYPES[type_name]
	var side: int = randi() % 4
	var pos: Vector2 = Vector2.ZERO
	if side == 0:
		pos = Vector2(randf_range(0, ARENA_SIZE.x), -80)
	elif side == 1:
		pos = Vector2(randf_range(0, ARENA_SIZE.x), ARENA_SIZE.y + 80)
	elif side == 2:
		pos = Vector2(-80, randf_range(0, ARENA_SIZE.y))
	else:
		pos = Vector2(ARENA_SIZE.x + 80, randf_range(0, ARENA_SIZE.y))

	var level_scale: float = 1.0 + (wave - 1) * 0.08
	var hp: int = int(data.hp * level_scale)
	enemies.append({
		"pos": pos, "hp": hp, "max_hp": hp,
		"attack": int(data.attack * level_scale),
		"speed": data.speed, "exp": data.exp, "gold": data.gold,
		"type": type_name,
		"color": Color(data.color[0], data.color[1], data.color[2]),
		"size": data.size, "hit_flash": 0.0, "attack_timer": 0.0,
		"is_boss": false,
	})

func _spawn_boss() -> void:
	var data: Dictionary = BOSS_DATA["goblin_lord"]
	var level_scale: float = 1.0 + (wave - 1) * 0.12
	var hp: int = int(data.hp * level_scale)
	enemies.append({
		"pos": Vector2(ARENA_SIZE.x * 0.5, -120),
		"hp": hp, "max_hp": hp,
		"attack": int(data.attack * level_scale),
		"speed": data.speed, "exp": data.exp, "gold": data.gold,
		"type": "goblin_lord",
		"color": Color(data.color[0], data.color[1], data.color[2]),
		"size": data.size, "hit_flash": 0.0, "attack_timer": 0.0,
		"is_boss": true,
	})
	_add_log("⚠️ BOSS: Goblin Lord!")


# ══════════════════════════════════════════════════════════════════════════════
# UPDATE LOGIC
# ══════════════════════════════════════════════════════════════════════════════

func _update_skills(delta: float) -> void:
	# Update slot cooldowns
	for slot: Dictionary in skill_slots:
		if slot.cooldown > 0.0:
			slot.cooldown = maxf(0.0, slot.cooldown - delta)
	if heal_slot.cooldown > 0.0:
		heal_slot.cooldown = maxf(0.0, heal_slot.cooldown - delta)
	# Legacy cooldowns for backward compat
	for id: String in skills.keys():
		skills[id].cooldown = maxf(0.0, skills[id].cooldown - delta)
	# Auto-use AI
	_auto_use_skills()

func _regen_mp(delta: float) -> void:
	hero.mp = mini(hero.max_mp, hero.mp + int(hero.mp_regen * delta))

func _auto_heal_if_needed() -> void:
	if not bool(game_settings.auto_heal):
		return
	if hero.max_hp <= 0 or hero.hp <= 0:
		return
	if float(hero.hp) / float(hero.max_hp) >= 0.30:
		return
	if heal_slot.item != null and heal_slot.cooldown <= 0.0:
		_use_heal_slot()

func _update_enemies(delta: float) -> void:
	for enemy: Dictionary in enemies:
		var to_hero: Vector2 = hero.pos - enemy.pos
		var attack_range: float = enemy.size + 40.0
		if to_hero.length() > attack_range:
			enemy.pos += to_hero.normalized() * enemy.speed * delta
		else:
			enemy.attack_timer -= delta
			if enemy.attack_timer <= 0.0:
				enemy.attack_timer = 1.2
				_enemy_attack_hero(enemy)
		enemy.hit_flash = maxf(0.0, enemy.hit_flash - delta)

func _enemy_attack_hero(enemy: Dictionary) -> void:
	if randf() < hero.dodge_chance:
		_spawn_damage_text(hero.pos + Vector2(0, -60), "DODGE", "dodge")
		return
	var raw_dmg: int = maxi(1, enemy.attack - hero.defence)
	hero.hp -= raw_dmg
	_spawn_damage_text(hero.pos + Vector2(0, -60), str(raw_dmg), "enemy")
	if hero.hp <= 0:
		hero.hp = 0
		_trigger_game_over()

func _update_hero(delta: float) -> void:
	hero.attack_timer = maxf(0.0, hero.attack_timer - delta)
	var target: Variant = _nearest_enemy()
	if target == null:
		if wave_batch == 1:
			wave_batch = 2
			_spawn_enemy_batch()
			_add_log("Wave %d: second batch" % wave)
		else:
			wave += 1
			hero.hp = mini(hero.max_hp, hero.hp + int(hero.max_hp * 0.25))
			hero.mp = mini(hero.max_mp, hero.mp + 20)
			_spawn_wave()
		return

	var to_target: Vector2 = target.pos - hero.pos
	hero.facing = signf(to_target.x) if absf(to_target.x) > 1.0 else hero.facing
	if to_target.length() > HERO_ATTACK_RANGE:
		hero.pos += to_target.normalized() * HERO_SPEED * delta
	else:
		_attack_target(target)

func _attack_target(enemy: Dictionary) -> void:
	if hero.attack_timer > 0.0:
		return
	hero.attack_timer = HERO_ATTACK_COOLDOWN
	_trigger_attack_motion(1.0, 0.16)
	var dmg: int = _calculate_hero_damage()
	var is_crit: bool = randf() < hero.crit_chance
	if is_crit:
		dmg = int(dmg * hero.crit_multiplier)
	_damage_enemy(enemy, dmg, "crit" if is_crit else "normal")

func _calculate_hero_damage() -> int:
	var base: int = hero.attack
	if equipment.weapon != null:
		base += equipment.weapon.get("attack", 0)
	if equipment.accessory != null:
		base += equipment.accessory.get("attack", 0)
	return base

func _use_skill(id: String) -> void:
	if game_over:
		return
	if skills[id].cooldown > 0.0:
		return
	if hero.mp < skills[id].mp_cost:
		_add_log("Not enough MP!")
		return
	var used: bool = false
	if id == "whirlwind":
		used = _skill_whirlwind()
	elif id == "charge":
		used = _skill_charge()
	elif id == "triple_slash":
		used = _skill_triple_slash()
	if used:
		hero.mp -= skills[id].mp_cost
		skills[id].cooldown = skills[id].max_cooldown

func _use_skill_slot(slot_idx: int) -> void:
	if game_over:
		return
	# Heal slot (Q)
	if slot_idx == -1:
		_use_heal_slot()
		return
	if slot_idx < 0 or slot_idx >= skill_slots.size():
		return
	var slot: Dictionary = skill_slots[slot_idx]
	if slot.item == null:
		return
	if slot.cooldown > 0.0:
		return
	var item: Dictionary = slot.item
	var mp_cost: int = item.get("mp_cost", 30)
	if hero.mp < mp_cost:
		_add_log("Not enough MP for %s!" % item.name)
		return

	var used: bool = false
	var skill_id: String = item.get("skill_id", "")
	if skill_id == "charge":
		used = _skill_charge()
	elif skill_id == "whirlwind":
		used = _skill_whirlwind()
	elif skill_id == "triple_slash":
		used = _skill_triple_slash()

	if not used:
		return
	hero.mp -= mp_cost
	slot.cooldown = SKILL_COOLDOWN
	_add_log("%s %s!" % [item.icon, item.name])

func _use_heal_slot() -> void:
	if heal_slot.item == null:
		return
	if heal_slot.cooldown > 0.0:
		return
	var heal_val: int = heal_slot.item.get("value", 30)
	hero.hp = mini(hero.max_hp, hero.hp + heal_val)
	_add_log("❤️ Used potion! +%d HP" % heal_val)
	_spawn_ring(hero.pos, Color(0.3, 0.9, 0.3), 60)
	heal_slot.cooldown = 2.0
	# Remove consumable
	heal_slot.item = null

func _choose_skill(skill_id: String) -> void:
	if skill_points <= 0:
		return
	var def: Dictionary = SKILL_DEFS[skill_id]
	# Check if already in a slot (upgrade)
	var existing_slot: int = -1
	for i: int in range(skill_slots.size()):
		if skill_slots[i].item != null and skill_slots[i].item.get("skill_id", "") == skill_id:
			existing_slot = i
			break

	if existing_slot >= 0:
		# Upgrade
		var current_level: int = skill_slots[existing_slot].item.get("level", 1)
		skill_slots[existing_slot].item = _create_skill_item(skill_id, current_level + 1)
		_add_log("⬆️ %s upgraded to Lv.%d!" % [def.name, current_level + 1])
	else:
		# Learn — find empty slot
		var target_slot: int = -1
		for i: int in range(skill_slots.size()):
			if skill_slots[i].item == null:
				target_slot = i
				break
		if target_slot == -1:
			target_slot = skill_slots.size() - 1  # Overwrite last
		skill_slots[target_slot].item = _create_skill_item(skill_id, 1)
		skill_slots[target_slot].cooldown = 0.0
		_add_log("✨ Learned %s %s!" % [def.icon, def.name])

	skill_points -= 1
	if skill_points <= 0:
		skill_choice_visible = false
		skill_choice_panel.visible = false
	else:
		# Refresh header
		var header_node: Label = skill_choice_panel.find_child("SkillChoiceHeader", true, false) as Label
		if header_node:
			header_node.text = "Choose a Skill (Points: %d)" % skill_points

func _create_skill_item(skill_id: String, level: int) -> Dictionary:
	var def: Dictionary = SKILL_DEFS[skill_id]
	var mp_cost: int = int(def.base_mp * (1.0 + (level - 1) * 0.12))
	return {
		"skill_id": skill_id,
		"name": def.name,
		"icon": def.icon,
		"level": level,
		"mp_cost": mp_cost,
		"cooldown_time": SKILL_COOLDOWN,
		"type": "skill",
	}

func _show_skill_choice() -> void:
	skill_choice_visible = true
	skill_choice_panel.visible = true
	var header_node: Label = skill_choice_panel.find_child("SkillChoiceHeader", true, false) as Label
	if header_node:
		header_node.text = "Choose a Skill (Points: %d)" % skill_points

func _auto_use_skills() -> void:
	if enemies.is_empty():
		return
	var nearest: Variant = _nearest_enemy()
	if nearest == null:
		return

	var nearby_count: int = 0
	for enemy: Dictionary in enemies:
		if hero.pos.distance_to(enemy.pos) < 260.0:
			nearby_count += 1

	for slot: Dictionary in skill_slots:
		if slot.item == null or slot.cooldown > 0.0:
			continue
		var mp_cost: int = slot.item.get("mp_cost", 30)
		if hero.mp < mp_cost:
			continue
		var sid: String = slot.item.get("skill_id", "")
		# Whirlwind when surrounded
		if sid == "whirlwind" and nearby_count >= 3:
			_use_skill_slot_by_ref(slot)
			return
		# Charge on close targets
		if sid == "charge" and hero.pos.distance_to(nearest.pos) < 240.0:
			_use_skill_slot_by_ref(slot)
			return
		# Triple Slash as finisher
		if sid == "triple_slash" and hero.pos.distance_to(nearest.pos) < HERO_ATTACK_RANGE + 60:
			_use_skill_slot_by_ref(slot)
			return

func _use_skill_slot_by_ref(slot: Dictionary) -> void:
	if slot.item == null or slot.cooldown > 0.0:
		return
	var mp_cost: int = slot.item.get("mp_cost", 30)
	if hero.mp < mp_cost:
		return
	var used: bool = false
	var sid: String = slot.item.get("skill_id", "")
	if sid == "charge":
		used = _skill_charge()
	elif sid == "whirlwind":
		used = _skill_whirlwind()
	elif sid == "triple_slash":
		used = _skill_triple_slash()
	if used:
		hero.mp -= mp_cost
		slot.cooldown = SKILL_COOLDOWN

func _skill_whirlwind() -> bool:
	_trigger_attack_motion(1.2, 0.2)
	var hit: int = 0
	for enemy: Dictionary in enemies.duplicate():
		if hero.pos.distance_to(enemy.pos) <= 220:
			var dmg: int = int(_calculate_hero_damage() * 1.8)
			_damage_enemy(enemy, dmg, "skill")
			hit += 1
	if hit == 0:
		return false
	_spawn_ring(hero.pos, Color(0.4, 0.92, 1.0), 220)
	_spawn_ring(hero.pos, Color(0.75, 0.97, 1.0, 0.8), 170)
	_spawn_crescent_wave(hero.pos, 205.0, Color(0.58, 0.96, 1.0))
	_spawn_sparks(hero.pos, 42, Color(1.0, 0.9, 0.35))
	_spawn_impact_star(hero.pos, Color(0.8, 0.96, 1.0), 20.0)
	_add_log("🌀 Whirlwind hit %d!" % hit)
	return true

func _skill_charge() -> bool:
	var target: Variant = _nearest_enemy()
	if target == null:
		return false
	_trigger_attack_motion(1.5, 0.18)
	var start: Vector2 = hero.pos
	var to_target: Vector2 = target.pos - hero.pos
	hero.pos = target.pos - to_target.normalized() * 54.0
	if absf(to_target.x) > 1.0:
		hero.facing = signf(to_target.x)
	var dmg: int = int(_calculate_hero_damage() * 2.8)
	_damage_enemy(target, dmg, "skill")
	_spawn_speed_lines(start, hero.pos)
	_spawn_ring(hero.pos, Color(1.0, 0.5, 0.2), 150)
	_spawn_ring(hero.pos, Color(1.0, 0.78, 0.32, 0.85), 110)
	_spawn_sparks(hero.pos, 36, Color(1.0, 0.75, 0.22))
	_spawn_impact_star(hero.pos, Color(1.0, 0.85, 0.45), 30.0)
	_add_log("⚡ Charge!")
	return true

func _skill_triple_slash() -> bool:
	var target: Variant = _nearest_enemy()
	if target == null or hero.pos.distance_to(target.pos) > HERO_ATTACK_RANGE + 60:
		return false
	_trigger_attack_motion(1.35, 0.24)
	for i: int in range(3):
		var dmg: int = int(_calculate_hero_damage() * 1.3)
		_damage_enemy(target, dmg, "skill")
		_spawn_slash(target.pos + Vector2(0, -18), i)
		_spawn_crescent_wave(target.pos + Vector2(0, -18), 56.0 + i * 18.0, Color(0.85, 0.97, 1.0))
	_spawn_sparks(target.pos, 24, Color(0.75, 0.92, 1.0))
	_spawn_impact_star(target.pos, Color(0.95, 0.98, 1.0), 26.0)
	_add_log("🗡️ Triple Slash!")
	return true


# ══════════════════════════════════════════════════════════════════════════════
# DAMAGE & DEATH
# ══════════════════════════════════════════════════════════════════════════════

func _damage_enemy(enemy: Dictionary, amount: int, kind: String) -> void:
	enemy.hp -= amount
	enemy.hit_flash = 0.14
	_spawn_damage_text(enemy.pos + Vector2(0, -56), str(amount), kind)
	if kind == "skill":
		_trigger_impact_feedback(1.0, Color(0.85, 0.95, 1.0, 0.9))
		_spawn_impact_star(enemy.pos, Color(0.9, 0.97, 1.0), 24.0)
		_spawn_sparks(enemy.pos, 18, Color(0.75, 0.92, 1.0))
		_spawn_ring(enemy.pos, Color(0.75, 0.9, 1.0, 0.8), 72.0)
	elif kind == "crit":
		_trigger_impact_feedback(0.85, Color(1.0, 0.86, 0.45, 0.9))
		_spawn_impact_star(enemy.pos, Color(1.0, 0.9, 0.5), 22.0)
		_spawn_sparks(enemy.pos, 14, Color(1.0, 0.84, 0.35))
		_spawn_ring(enemy.pos, Color(1.0, 0.78, 0.22, 0.75), 64.0)
	else:
		_trigger_impact_feedback(0.55, Color(1.0, 1.0, 1.0, 0.8))
		_spawn_sparks(enemy.pos, 10, Color(0.9, 0.9, 0.95))
	if enemy.hp <= 0:
		_on_enemy_killed(enemy)
		enemies.erase(enemy)

func _trigger_attack_motion(strength: float, duration: float) -> void:
	attack_motion_strength = maxf(attack_motion_strength, strength)
	attack_motion_duration = maxf(attack_motion_duration, duration)
	attack_motion_timer = attack_motion_duration

func _trigger_impact_feedback(power: float, flash_color: Color) -> void:
	camera_shake_strength = maxf(camera_shake_strength, 14.0 * power)
	camera_shake_duration = maxf(camera_shake_duration, 0.13 + 0.06 * power)
	camera_shake_timer = camera_shake_duration
	impact_flash_strength = maxf(impact_flash_strength, 0.11 * power)
	impact_flash_duration = maxf(impact_flash_duration, 0.08 + 0.05 * power)
	impact_flash_timer = impact_flash_duration
	impact_flash_color = flash_color

func _on_enemy_killed(enemy: Dictionary) -> void:
	hero.kills += 1
	hero.exp += enemy.exp
	var gold_amount: int = enemy.gold + randi() % (maxi(1, enemy.gold / 2))
	_spawn_gold_drop(enemy.pos, gold_amount)
	if enemy.get("is_boss", false):
		var gem_reward: int = 25 + wave * 2
		gems += gem_reward
		_add_log("💎 Boss reward: +%d Gems" % gem_reward)
	_check_level_up()
	_roll_item_drop(enemy)

func _check_level_up() -> void:
	while hero.exp >= hero.exp_to_next and hero.level < 30:
		hero.exp -= hero.exp_to_next
		hero.level += 1
		hero.max_hp += 12 + hero.level * 2
		hero.hp = hero.max_hp
		hero.max_mp += 5
		hero.mp = hero.max_mp
		hero.attack += 3 + int(hero.level * 0.5)
		hero.defence += 1
		hero.crit_chance = minf(0.45, hero.crit_chance + 0.005)
		if hero.level - 1 < EXP_TABLE.size():
			hero.exp_to_next = EXP_TABLE[hero.level - 1]
		else:
			hero.exp_to_next = int(hero.exp_to_next * 1.4)
		_spawn_ring(hero.pos, Color(1.0, 0.95, 0.4), 180)
		_spawn_sparks(hero.pos, 60, Color(1.0, 1.0, 0.6))
		_add_log("⬆️ LEVEL UP! Lv.%d" % hero.level)
		# Grant skill point every SKILL_REWARD_INTERVAL levels
		if hero.level % SKILL_REWARD_INTERVAL == 0 and not claimed_skill_levels.has(hero.level):
			claimed_skill_levels.append(hero.level)
			skill_points += 1
			gems += 50
			_add_log("🌟 Skill Point earned! Press P to choose.")
			_add_log("💎 Level milestone: +50 Gems")
			_show_skill_choice()

func _roll_item_drop(enemy: Dictionary) -> void:
	var drop_chance: float = 0.08
	if enemy.is_boss:
		drop_chance = 0.6
	if randf() > drop_chance:
		return
	if inventory.size() >= INVENTORY_MAX:
		return
	var item: Dictionary = {}
	if randi() % 2 == 0:
		var bonus: int = 2 + randi() % (3 + wave)
		item = {"name": "Sword +%d" % bonus, "icon": "⚔️", "type": "weapon", "attack": bonus, "defence": 0}
	else:
		var bonus: int = 1 + randi() % (2 + int(wave * 0.5))
		item = {"name": "Armor +%d" % bonus, "icon": "🛡️", "type": "armor", "attack": 0, "defence": bonus}
	inventory.append(item)
	_add_log("✨ Found: %s" % item.name)


# ══════════════════════════════════════════════════════════════════════════════
# GOLD DROPS
# ══════════════════════════════════════════════════════════════════════════════

func _spawn_gold_drop(pos: Vector2, amount: int) -> void:
	gold_drops.append({
		"pos": pos + Vector2(randf_range(-20, 20), randf_range(-20, 20)),
		"amount": amount, "age": 0.0,
	})

func _update_gold_drops(delta: float) -> void:
	for drop: Dictionary in gold_drops.duplicate():
		drop.age += delta
		if bool(game_settings.auto_loot) and hero.pos.distance_to(drop.pos) < 60.0:
			hero.gold += drop.amount
			gold_drops.erase(drop)
		elif drop.age > 15.0:
			gold_drops.erase(drop)


# ══════════════════════════════════════════════════════════════════════════════
# TOWN
# ══════════════════════════════════════════════════════════════════════════════

func _update_town(delta: float) -> void:
	var viewport: Vector2 = get_viewport_rect().size
	var speed: float = 200.0 * delta
	var dx: float = touch_direction.x
	var dy: float = touch_direction.y
	if Input.is_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP):
		dy -= 1.0
	if Input.is_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN):
		dy += 1.0
	if Input.is_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT):
		dx -= 1.0
	if Input.is_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT):
		dx += 1.0
	dx = clampf(dx, -1.0, 1.0)
	dy = clampf(dy, -1.0, 1.0)
	if absf(dx) > 0.0 and absf(dy) > 0.0:
		dx *= 0.707
		dy *= 0.707
	town_hero_pos.x = clampf(town_hero_pos.x + dx * speed, 40.0, viewport.x - 40.0)
	town_hero_pos.y = clampf(town_hero_pos.y + dy * speed, 80.0, viewport.y - 40.0)

func _draw_town() -> void:
	var viewport: Vector2 = get_viewport_rect().size
	draw_set_transform(Vector2.ZERO)

	# Ground (earthy green)
	draw_rect(Rect2(Vector2.ZERO, viewport), Color(0.18, 0.29, 0.18))

	# Lighter grass patches
	for i: int in range(12):
		var gx: float = fmod(i * 137.0 + 40.0, viewport.x)
		var gy: float = fmod(i * 83.0 + 60.0, viewport.y * 0.75)
		draw_circle(Vector2(gx, gy), 50.0 + fmod(i, 3) * 10.0, Color(0.22, 0.35, 0.22))

	# Paths
	draw_rect(Rect2(Vector2(0, viewport.y * 0.46), Vector2(viewport.x, 50)), Color(0.36, 0.27, 0.19))
	draw_rect(Rect2(Vector2(viewport.x * 0.47, viewport.y * 0.18), Vector2(45, viewport.y * 0.55)), Color(0.36, 0.27, 0.19))

	# Draw NPCs
	for npc: Dictionary in town_npcs:
		var nx: float = npc.x_ratio * viewport.x
		var ny: float = npc.y_ratio * viewport.y
		var npc_color: Color = npc.color

		# NPC body
		draw_circle(Vector2(nx, ny + 8), 18, Color(0, 0, 0, 0.2))
		draw_circle(Vector2(nx, ny), 22, npc_color)
		draw_circle(Vector2(nx, ny - 14), 12, Color(1.0, 0.82, 0.65))

		# Name + icon
		draw_string(ThemeDB.fallback_font, Vector2(nx - 30, ny - 38), "%s %s" % [npc.icon, npc.name], HORIZONTAL_ALIGNMENT_CENTER, 80, 12, Color(1.0, 1.0, 1.0, 0.9))

		# Interaction hint
		var dist: float = town_hero_pos.distance_to(Vector2(nx, ny))
		if dist < 100.0:
			draw_string(ThemeDB.fallback_font, Vector2(nx - 20, ny + 36), "[E] Talk", HORIZONTAL_ALIGNMENT_CENTER, 60, 11, Color(1.0, 0.9, 0.4, 0.85))

	# Draw town hero (Rosa - FF6 style mini)
	var tp: Vector2 = town_hero_pos
	var tbob: float = sin(game_time * 4.0) * 1.0
	draw_circle(tp + Vector2(0, 14), 14, Color(0, 0, 0, 0.2))
	# Cape
	var tsway: float = sin(game_time * 3.0) * 2.0
	draw_line(tp + Vector2(-4, -2), tp + Vector2(-16, 12 + tsway), Color(0.7, 0.12, 0.18), 6)
	draw_line(tp + Vector2(-2, 2), tp + Vector2(-14, 14 + tsway), Color(0.45, 0.06, 0.1), 4)
	# Body / armour
	draw_circle(tp + Vector2(0, 2 + tbob), 11, Color(0.45, 0.48, 0.58))
	draw_circle(tp + Vector2(0, -1 + tbob), 9, Color(0.6, 0.65, 0.78))
	# Head
	draw_circle(tp + Vector2(0, -14 + tbob), 9, Color(1.0, 0.84, 0.72))
	# Hair
	draw_circle(tp + Vector2(-4, -20 + tbob), 5, Color(0.95, 0.45, 0.55))
	draw_circle(tp + Vector2(2, -21 + tbob), 5, Color(0.95, 0.45, 0.55))
	draw_circle(tp + Vector2(5, -19 + tbob), 4, Color(0.95, 0.45, 0.55))
	draw_line(tp + Vector2(-6, -16 + tbob), tp + Vector2(-10, -4 + tbob + tsway * 0.5), Color(0.95, 0.45, 0.55), 3)
	# Tiara
	draw_circle(tp + Vector2(0, -22 + tbob), 2, Color(0.85, 0.75, 0.2))
	# Eyes
	draw_circle(tp + Vector2(-2, -14 + tbob), 1.5, Color(0.2, 0.45, 0.8))
	draw_circle(tp + Vector2(3, -14 + tbob), 1.5, Color(0.2, 0.45, 0.8))
	# Name
	draw_string(ThemeDB.fallback_font, tp + Vector2(-10, 26), "Rosa", HORIZONTAL_ALIGNMENT_CENTER, -1, 11, Color(1.0, 0.6, 0.75, 0.8))

	# Town label
	draw_string(ThemeDB.fallback_font, Vector2(viewport.x * 0.5 - 40, 30), "🏘️ Town  (WASD to move, E to interact)", HORIZONTAL_ALIGNMENT_CENTER, 300, 14, Color(0.8, 0.9, 0.8, 0.8))


# ══════════════════════════════════════════════════════════════════════════════
# GAME OVER
# ══════════════════════════════════════════════════════════════════════════════

func _trigger_game_over() -> void:
	game_over = true
	game_over_timer = 0.0
	_add_log("💀 Rosa has fallen...")
	_spawn_sparks(hero.pos, 80, Color(0.9, 0.2, 0.2))
	_spawn_ring(hero.pos, Color(1.0, 0.1, 0.1), 200)

func _draw_game_over() -> void:
	var viewport: Vector2 = get_viewport_rect().size
	draw_set_transform(Vector2.ZERO)
	# Dark overlay
	draw_rect(Rect2(Vector2.ZERO, viewport), Color(0.03, 0.03, 0.05, minf(0.88, game_over_timer * 2.0)))

	if game_over_timer > 0.6:
		var cx: float = viewport.x * 0.5
		var cy: float = viewport.y * 0.5

		# "Run Complete" kicker
		draw_string(ThemeDB.fallback_font, Vector2(cx - 40, cy - 100), "Run Complete", HORIZONTAL_ALIGNMENT_CENTER, -1, 14, Color(1.0, 0.83, 0.54))

		# "Game Over" title
		draw_string(ThemeDB.fallback_font, Vector2(cx - 80, cy - 50), "GAME OVER", HORIZONTAL_ALIGNMENT_CENTER, -1, 46, Color(1.0, 0.43, 0.43))

		# Stats
		draw_string(ThemeDB.fallback_font, Vector2(cx - 120, cy + 10), "Wave: %d    Level: %d" % [wave, hero.level], HORIZONTAL_ALIGNMENT_CENTER, -1, 20, Color(0.95, 0.93, 0.88))
		draw_string(ThemeDB.fallback_font, Vector2(cx - 150, cy + 40), "Kills: %d    Gold: %d    Gems: %d" % [hero.kills, hero.gold, gems], HORIZONTAL_ALIGNMENT_CENTER, -1, 20, Color(0.95, 0.93, 0.88))

		# Timer
		var m: int = int(game_time) / 60
		var s: int = int(game_time) % 60
		draw_string(ThemeDB.fallback_font, Vector2(cx - 60, cy + 70), "Time: %02d:%02d" % [m, s], HORIZONTAL_ALIGNMENT_CENTER, -1, 16, Color(0.7, 0.7, 0.7))

		# Restart prompt
		if game_over_timer > 1.5:
			var pulse: float = 0.7 + 0.3 * sin(game_over_timer * 3.0)
			draw_string(ThemeDB.fallback_font, Vector2(cx - 70, cy + 120), "⚔️ Tap to Restart", HORIZONTAL_ALIGNMENT_CENTER, -1, 24, Color(1.0, 0.9, 0.4, pulse))

func _input(event: InputEvent) -> void:
	if game_over and event is InputEventMouseButton:
		if event.pressed and game_over_timer > 1.5:
			_restart_game()
	if event is InputEventKey and event.pressed:
		if event.keycode == KEY_E:
			if in_town:
				_interact_nearest_npc()
			else:
				_auto_equip_best()
		elif event.keycode == KEY_I:
			_toggle_inventory()
		elif event.keycode == KEY_T:
			_toggle_town()
		elif event.keycode == KEY_P:
			if skill_points > 0:
				_show_skill_choice()
			elif skill_choice_visible:
				skill_choice_visible = false
				skill_choice_panel.visible = false
		elif event.keycode == KEY_Q:
			_use_skill_slot(-1)
		elif event.keycode == KEY_1:
			_use_skill_slot(0)
		elif event.keycode == KEY_2:
			_use_skill_slot(1)
		elif event.keycode == KEY_3:
			_use_skill_slot(2)
		elif event.keycode == KEY_4:
			_use_skill_slot(3)
		elif event.keycode == KEY_ESCAPE:
			if skill_choice_visible:
				skill_choice_visible = false
				skill_choice_panel.visible = false
			elif shop_visible:
				shop_window.visible = false
				shop_visible = false
			elif inv_visible:
				_toggle_inventory()
			elif settings_visible:
				_toggle_settings()

func _interact_nearest_npc() -> void:
	var viewport: Vector2 = get_viewport_rect().size
	var closest_id: String = ""
	var closest_dist: float = INF
	for npc: Dictionary in town_npcs:
		var nx: float = npc.x_ratio * viewport.x
		var ny: float = npc.y_ratio * viewport.y
		var d: float = town_hero_pos.distance_to(Vector2(nx, ny))
		if d < closest_dist:
			closest_dist = d
			closest_id = npc.id
	if closest_dist < 100.0 and closest_id != "":
		_open_shop(closest_id)
	else:
		_add_log("No NPC nearby. Walk closer!")

func _restart_game() -> void:
	game_over = false
	game_over_timer = 0.0
	game_time = 0.0
	in_town = false
	town_btn.text = "🏘️ Town"
	shop_visible = false
	shop_window.visible = false
	inv_visible = false
	inv_window.visible = false
	settings_visible = false
	settings_window.visible = false
	wave = 1
	enemies.clear()
	particles.clear()
	slashes.clear()
	gold_drops.clear()
	log_messages.clear()
	hero.level = 1
	hero.exp = 0
	hero.exp_to_next = 50
	hero.hp = 120
	hero.max_hp = 120
	hero.mp = 100
	hero.max_mp = 100
	hero.attack = 18
	hero.defence = 5
	hero.crit_chance = 0.12
	hero.gold = 0
	hero.kills = 0
	hero.pos = Vector2(ARENA_SIZE.x * 0.35, ARENA_SIZE.y * 0.5)
	hero.attack_timer = 0.0
	equipment.weapon = null
	equipment.armor = null
	equipment.accessory = null
	inventory.clear()
	for id: String in skills.keys():
		skills[id].cooldown = 0.0
	# Reset skill slots
	for slot: Dictionary in skill_slots:
		slot.item = null
		slot.cooldown = 0.0
	heal_slot.item = null
	heal_slot.cooldown = 0.0
	skill_points = 1
	claimed_skill_levels.clear()
	skill_choice_visible = false
	skill_choice_panel.visible = false
	_show_skill_choice()
	chat_visible = true
	if chat_panel:
		chat_panel.visible = chat_visible
	if chat_input:
		chat_input.editable = chat_visible
	_spawn_wave()
	_add_log("⚔️ New adventure begins!")


# ══════════════════════════════════════════════════════════════════════════════
# EQUIPMENT
# ══════════════════════════════════════════════════════════════════════════════

func _auto_equip_best() -> void:
	for i: int in range(inventory.size() - 1, -1, -1):
		var item: Dictionary = inventory[i]
		if item.type == "weapon":
			var current_atk: int = 0
			if equipment.weapon != null:
				current_atk = equipment.weapon.get("attack", 0)
			if item.attack > current_atk:
				if equipment.weapon != null:
					inventory.append(equipment.weapon)
				equipment.weapon = item
				inventory.remove_at(i)
				_add_log("Equipped: %s" % item.name)
		elif item.type == "armor":
			var current_def: int = 0
			if equipment.armor != null:
				current_def = equipment.armor.get("defence", 0)
			if item.defence > current_def:
				if equipment.armor != null:
					inventory.append(equipment.armor)
				equipment.armor = item
				inventory.remove_at(i)
				_add_log("Equipped: %s" % item.name)
		elif item.type == "accessory":
			var current_score: int = 0
			if equipment.accessory != null:
				current_score = equipment.accessory.get("attack", 0) + equipment.accessory.get("defence", 0)
			var item_score: int = item.get("attack", 0) + item.get("defence", 0)
			if item_score > current_score:
				if equipment.accessory != null:
					inventory.append(equipment.accessory)
				equipment.accessory = item
				inventory.remove_at(i)
				_add_log("Equipped: %s" % item.name)
	_recalculate_equipped_defence()
	if inv_visible:
		_refresh_inventory_ui()

func _recalculate_equipped_defence() -> void:
	hero.defence = 5 + hero.level
	if equipment.armor != null:
		hero.defence += equipment.armor.get("defence", 0)
	if equipment.accessory != null:
		hero.defence += equipment.accessory.get("defence", 0)


# ══════════════════════════════════════════════════════════════════════════════
# UTILITIES
# ══════════════════════════════════════════════════════════════════════════════

func _nearest_enemy() -> Variant:
	var best: Dictionary = {}
	var best_dist: float = INF
	for enemy: Dictionary in enemies:
		var d: float = hero.pos.distance_squared_to(enemy.pos)
		if d < best_dist:
			best = enemy
			best_dist = d
	return best if not best.is_empty() else null


# ══════════════════════════════════════════════════════════════════════════════
# PARTICLES & EFFECTS
# ══════════════════════════════════════════════════════════════════════════════

func _update_particles(delta: float) -> void:
	for p: Dictionary in particles.duplicate():
		p.age += delta
		p.pos += p.vel * delta
		p.vel *= 0.94
		if p.age >= p.life:
			particles.erase(p)
	for s: Dictionary in slashes.duplicate():
		s.age += delta
		if s.age >= s.life:
			slashes.erase(s)

func _update_camera(delta: float) -> void:
	var viewport: Vector2 = get_viewport_rect().size
	var target: Vector2 = hero.pos - viewport * 0.5
	target.x = clampf(target.x, 0.0, maxf(0.0, ARENA_SIZE.x - viewport.x))
	target.y = clampf(target.y, 0.0, maxf(0.0, ARENA_SIZE.y - viewport.y))
	camera_pos = camera_pos.lerp(target, 1.0 - exp(-8.0 * delta))
	if bool(game_settings.screen_shake) and camera_shake_timer > 0.0 and camera_shake_duration > 0.0:
		var shake_t: float = camera_shake_timer / camera_shake_duration
		var amp: float = camera_shake_strength * shake_t
		camera_pos += Vector2(randf_range(-amp, amp), randf_range(-amp, amp))


# ══════════════════════════════════════════════════════════════════════════════
# DRAWING
# ══════════════════════════════════════════════════════════════════════════════

func _draw_arena() -> void:
	draw_rect(Rect2(Vector2.ZERO, ARENA_SIZE), Color(0.08, 0.13, 0.11))
	for x: int in range(0, int(ARENA_SIZE.x), 160):
		draw_line(Vector2(x, 0), Vector2(x, ARENA_SIZE.y), Color(0.12, 0.18, 0.15), 1)
	for y: int in range(0, int(ARENA_SIZE.y), 160):
		draw_line(Vector2(0, y), Vector2(ARENA_SIZE.x, y), Color(0.12, 0.18, 0.15), 1)

func _draw_hero() -> void:
	var pos: Vector2 = hero.pos
	var f: float = hero.facing  # 1.0 = right, -1.0 = left
	var bob: float = sin(game_time * 5.0) * 1.5  # Idle breathing bob
	var swing: float = 0.0
	if attack_motion_timer > 0.0 and attack_motion_duration > 0.0:
		var atk_phase: float = 1.0 - (attack_motion_timer / attack_motion_duration)
		swing = sin(atk_phase * PI) * attack_motion_strength * 8.0
		pos += Vector2(f * swing * 0.35, -absf(swing) * 0.18)

	# ─── Shadow ───────────────────────────────────────────────────────────────
	draw_circle(pos + Vector2(0, 28), 22, Color(0, 0, 0, 0.25))

	# ─── Cape (billowing behind, FF6 style) ───────────────────────────────────
	var cape_color: Color = Color(0.7, 0.12, 0.18)
	var cape_inner: Color = Color(0.45, 0.06, 0.1)
	var cape_sway: float = sin(game_time * 3.0) * 3.0
	# Cape flows opposite facing direction
	draw_line(pos + Vector2(-f * 8, -6), pos + Vector2(-f * 28, 18 + cape_sway), cape_color, 10)
	draw_line(pos + Vector2(-f * 10, -2), pos + Vector2(-f * 32, 22 + cape_sway), cape_inner, 7)
	draw_line(pos + Vector2(-f * 6, 4), pos + Vector2(-f * 26, 26 + cape_sway * 0.7), cape_color, 8)

	# ─── Boots (armoured, FF6 chunky style) ──────────────────────────────────
	var boot_color: Color = Color(0.35, 0.25, 0.15)
	var boot_metal: Color = Color(0.55, 0.5, 0.4)
	draw_circle(pos + Vector2(-6, 22 + bob), 8, boot_color)
	draw_circle(pos + Vector2(6, 22 + bob), 8, boot_color)
	# Boot trim
	draw_line(pos + Vector2(-10, 18 + bob), pos + Vector2(-2, 18 + bob), boot_metal, 2.5)
	draw_line(pos + Vector2(2, 18 + bob), pos + Vector2(10, 18 + bob), boot_metal, 2.5)

	# ─── Legs (armoured leggings) ────────────────────────────────────────────
	var leg_color: Color = Color(0.28, 0.3, 0.42)
	draw_line(pos + Vector2(-5, 8 + bob), pos + Vector2(-6, 20 + bob), leg_color, 6)
	draw_line(pos + Vector2(5, 8 + bob), pos + Vector2(6, 20 + bob), leg_color, 6)

	# ─── Body / Armour (breastplate) ─────────────────────────────────────────
	var armor_base: Color = Color(0.45, 0.48, 0.58)
	var armor_highlight: Color = Color(0.6, 0.65, 0.78)
	var armor_trim: Color = Color(0.8, 0.7, 0.3)
	# Main torso plate
	draw_circle(pos + Vector2(0, 2 + bob), 16, armor_base)
	draw_circle(pos + Vector2(0, -2 + bob), 13, armor_highlight)
	# Gold trim at waist
	draw_line(pos + Vector2(-14, 10 + bob), pos + Vector2(14, 10 + bob), armor_trim, 2.5)
	# Shoulder pauldrons
	draw_circle(pos + Vector2(-14, -6 + bob), 8, armor_base)
	draw_circle(pos + Vector2(14, -6 + bob), 8, armor_base)
	draw_circle(pos + Vector2(-14, -6 + bob), 5, armor_highlight)
	draw_circle(pos + Vector2(14, -6 + bob), 5, armor_highlight)
	# Pauldron trim
	draw_arc(pos + Vector2(-14, -6 + bob), 8, -0.5, 2.0, 12, armor_trim, 2)
	draw_arc(pos + Vector2(14, -6 + bob), 8, 1.14, 3.64, 12, armor_trim, 2)

	# ─── Arms ────────────────────────────────────────────────────────────────
	var arm_color: Color = Color(0.38, 0.4, 0.52)
	var hand_color: Color = Color(1.0, 0.82, 0.68)
	# Back arm (behind body)
	draw_line(pos + Vector2(-f * 12, -4 + bob), pos + Vector2(-f * 18, 8 + bob), arm_color, 5)
	# Front arm (holding sword)
	draw_line(pos + Vector2(f * 14, -6 + bob), pos + Vector2(f * (22 + swing * 0.55), -2 + bob - swing * 0.5), arm_color, 5)
	# Gauntlet on sword hand
	draw_circle(pos + Vector2(f * (22 + swing * 0.55), -2 + bob - swing * 0.5), 4, armor_base)

	# ─── Sword ───────────────────────────────────────────────────────────────
	var sword_base: Color = Color(0.85, 0.88, 0.95)
	var sword_edge: Color = Color(0.95, 0.97, 1.0)
	var guard_color: Color = Color(0.8, 0.65, 0.15)
	if equipment.weapon != null:
		sword_base = Color(0.9, 0.78, 0.2)
		sword_edge = Color(1.0, 0.9, 0.4)
		guard_color = Color(0.9, 0.3, 0.1)
	# Blade
	var sword_start: Vector2 = pos + Vector2(f * (24 + swing * 0.45), -4 + bob - swing * 0.55)
	var sword_end: Vector2 = pos + Vector2(f * (56 + swing * 1.2), -40 + bob - swing * 1.4)
	draw_line(sword_start, sword_end, sword_base, 5)
	draw_line(sword_start + Vector2(f * 1, -1), sword_end + Vector2(f * 1, -1), sword_edge, 2)
	# Guard (crossguard)
	draw_line(sword_start + Vector2(-f * 2, -6), sword_start + Vector2(-f * 2, 6), guard_color, 4)
	# Pommel
	draw_circle(sword_start + Vector2(-f * 4, 0), 3, guard_color)
	# Tip sparkle
	var sparkle: float = 0.5 + 0.5 * sin(game_time * 8.0)
	draw_circle(sword_end, 2.5 * sparkle, Color(1.0, 1.0, 1.0, sparkle * 0.6))

	# ─── Head ────────────────────────────────────────────────────────────────
	var skin: Color = Color(1.0, 0.84, 0.72)
	var hair: Color = Color(0.95, 0.45, 0.55)  # Pink/rose hair like Rosa
	# Neck
	draw_line(pos + Vector2(0, -8 + bob), pos + Vector2(0, -14 + bob), skin, 5)
	# Face
	draw_circle(pos + Vector2(0, -22 + bob), 12, skin)
	# Eyes (large, expressive FF6-style)
	var eye_x: float = f * 3
	draw_circle(pos + Vector2(eye_x - 3, -24 + bob), 3.5, Color.WHITE)
	draw_circle(pos + Vector2(eye_x + 3, -24 + bob), 3.5, Color.WHITE)
	draw_circle(pos + Vector2(eye_x - 3, -24 + bob), 2, Color(0.2, 0.45, 0.8))
	draw_circle(pos + Vector2(eye_x + 3, -24 + bob), 2, Color(0.2, 0.45, 0.8))
	draw_circle(pos + Vector2(eye_x - 3, -24.5 + bob), 1, Color.BLACK)
	draw_circle(pos + Vector2(eye_x + 3, -24.5 + bob), 1, Color.BLACK)
	# Eye highlights
	draw_circle(pos + Vector2(eye_x - 2, -25.5 + bob), 0.8, Color(1.0, 1.0, 1.0, 0.9))
	draw_circle(pos + Vector2(eye_x + 4, -25.5 + bob), 0.8, Color(1.0, 1.0, 1.0, 0.9))
	# Small nose
	draw_circle(pos + Vector2(f * 2, -20 + bob), 1.5, Color(0.95, 0.75, 0.65))
	# Mouth (slight smile)
	draw_arc(pos + Vector2(f * 1, -17 + bob), 3, 0.3, 2.8, 8, Color(0.8, 0.4, 0.4), 1.5)

	# ─── Hair (flowing, FF6 style) ──────────────────────────────────────────
	var hair_sway: float = sin(game_time * 2.5) * 2.0
	# Bangs
	draw_circle(pos + Vector2(-6, -30 + bob), 6, hair)
	draw_circle(pos + Vector2(0, -32 + bob), 7, hair)
	draw_circle(pos + Vector2(6, -30 + bob), 6, hair)
	draw_circle(pos + Vector2(-3, -28 + bob), 5, hair)
	draw_circle(pos + Vector2(4, -28 + bob), 5, hair)
	# Side hair flowing down
	draw_line(pos + Vector2(-10, -26 + bob), pos + Vector2(-14, -8 + bob + hair_sway), hair, 5)
	draw_line(pos + Vector2(-11, -24 + bob), pos + Vector2(-16, -4 + bob + hair_sway * 0.8), hair, 4)
	# Ponytail / back hair
	draw_line(pos + Vector2(-f * 2, -30 + bob), pos + Vector2(-f * 12, -16 + bob + hair_sway), hair, 6)
	draw_line(pos + Vector2(-f * 12, -16 + bob + hair_sway), pos + Vector2(-f * 14, 0 + bob + hair_sway * 1.2), hair, 5)
	draw_circle(pos + Vector2(-f * 14, 0 + bob + hair_sway * 1.2), 3, hair)
	# Hair ribbon / ornament
	draw_circle(pos + Vector2(-f * 4, -32 + bob), 3, Color(0.9, 0.8, 0.2))

	# ─── Helm / Tiara (light crown) ─────────────────────────────────────────
	var tiara_color: Color = Color(0.85, 0.75, 0.2)
	draw_arc(pos + Vector2(0, -30 + bob), 10, -2.7, -0.44, 12, tiara_color, 2.5)
	# Gem in centre
	draw_circle(pos + Vector2(0, -33 + bob), 2.5, Color(0.3, 0.6, 1.0))
	draw_circle(pos + Vector2(0, -33 + bob), 1.2, Color(0.6, 0.85, 1.0))

	# ─── Level label ─────────────────────────────────────────────────────────
	draw_string(ThemeDB.fallback_font, pos + Vector2(-14, -48 + bob), "Lv%d" % hero.level, HORIZONTAL_ALIGNMENT_CENTER, -1, 14, Color(1.0, 0.95, 0.75, 0.85))

	# ─── Name ────────────────────────────────────────────────────────────────
	draw_string(ThemeDB.fallback_font, pos + Vector2(-12, 38), "Rosa", HORIZONTAL_ALIGNMENT_CENTER, -1, 12, Color(1.0, 0.6, 0.75, 0.8))

func _draw_impact_flash() -> void:
	if not bool(game_settings.show_particles):
		return
	if impact_flash_timer <= 0.0 or impact_flash_duration <= 0.0:
		return
	var t: float = impact_flash_timer / impact_flash_duration
	var alpha: float = impact_flash_strength * t
	var viewport: Vector2 = get_viewport_rect().size
	var col: Color = impact_flash_color
	col.a = alpha
	draw_set_transform(Vector2.ZERO)
	draw_rect(Rect2(Vector2.ZERO, viewport), col)

func _draw_enemies() -> void:
	for enemy: Dictionary in enemies:
		var flash: bool = enemy.hit_flash > 0.0
		var sz: float = enemy.size
		var pos: Vector2 = enemy.pos
		var etype: String = enemy.type
		var pulse: float = 0.5 + 0.5 * sin(game_time * 4.0 + pos.x * 0.01)

		_draw_hd2d_enemy_shadow(pos, sz, enemy.is_boss)
		if bool(game_settings.show_particles):
			_draw_hd2d_enemy_aura(pos, sz, etype, enemy.is_boss, pulse)

		# Draw unique monster shape per type
		if etype == "mouse":
			_draw_monster_mouse(pos, sz, flash)
		elif etype == "wolf":
			_draw_monster_wolf(pos, sz, flash)
		elif etype == "goblin":
			_draw_monster_goblin(pos, sz, flash)
		elif etype == "skeleton":
			_draw_monster_skeleton(pos, sz, flash)
		elif etype == "spider":
			_draw_monster_spider(pos, sz, flash)
		elif etype == "ogre":
			_draw_monster_ogre(pos, sz, flash)
		elif etype == "wraith":
			_draw_monster_wraith(pos, sz, flash)
		elif etype == "demon":
			_draw_monster_demon(pos, sz, flash)
		elif etype == "goblin_lord":
			_draw_monster_boss(pos, sz, flash)
		else:
			# Fallback
			var color: Color = enemy.color if not flash else Color.WHITE
			draw_circle(pos, sz, color)

		# HP bar
		if bool(game_settings.show_hp_bars):
			var bar_w: float = sz * 2.2
			var ratio: float = float(enemy.hp) / float(enemy.max_hp)
			var bar_pos: Vector2 = pos + Vector2(-bar_w * 0.5, -sz - 16)
			draw_rect(Rect2(bar_pos, Vector2(bar_w, 6)), Color(0.1, 0.02, 0.02))
			draw_rect(Rect2(bar_pos + Vector2(0.5, 0.5), Vector2((bar_w - 1.0) * ratio, 5)), Color(0.9, 0.6, 0.1) if enemy.is_boss else Color(0.85, 0.15, 0.15))

		# Name for bosses or large enemies
		if enemy.is_boss:
			draw_string(ThemeDB.fallback_font, pos + Vector2(-24, -sz - 22), "⚠️ BOSS", HORIZONTAL_ALIGNMENT_CENTER, -1, 13, Color(1.0, 0.3, 0.2))
		elif sz >= 30:
			draw_string(ThemeDB.fallback_font, pos + Vector2(-20, sz + 18), etype, HORIZONTAL_ALIGNMENT_CENTER, -1, 11, Color(0.65, 0.65, 0.65, 0.7))

# ─── Individual Monster Drawers ──────────────────────────────────────────────

func _draw_hd2d_enemy_shadow(pos: Vector2, sz: float, is_boss: bool = false) -> void:
	var scale: float = 1.2 if is_boss else 1.0
	draw_circle(pos + Vector2(0, sz * 0.70), sz * 0.86 * scale, Color(0.0, 0.0, 0.0, 0.24))
	draw_circle(pos + Vector2(0, sz * 0.68), sz * 0.52 * scale, Color(0.0, 0.0, 0.0, 0.18))

func _draw_hd2d_enemy_aura(pos: Vector2, sz: float, etype: String, is_boss: bool, pulse: float) -> void:
	var col: Color = Color(0.35, 0.55, 0.9, 0.10 + pulse * 0.06)
	if etype == "wraith":
		col = Color(0.55, 0.35, 1.0, 0.16 + pulse * 0.08)
	elif etype == "demon":
		col = Color(1.0, 0.18, 0.06, 0.16 + pulse * 0.08)
	elif is_boss:
		col = Color(1.0, 0.68, 0.10, 0.18 + pulse * 0.08)
	elif etype == "skeleton":
		col = Color(0.75, 0.92, 1.0, 0.10 + pulse * 0.05)
	draw_circle(pos + Vector2(0, 2), sz * (1.08 + pulse * 0.10), col)

func _draw_hd2d_outline_circle(center: Vector2, radius: float, fill: Color, outline: Color = Color(0.03, 0.025, 0.035, 0.88), width: float = 3.0) -> void:
	draw_circle(center, radius + width, outline)
	draw_circle(center, radius, fill)

func _draw_hd2d_eye(center: Vector2, radius: float, iris: Color, angry: bool = false) -> void:
	draw_circle(center, radius + 1.2, Color(0.03, 0.02, 0.025, 0.9))
	draw_circle(center, radius, Color(1.0, 0.96, 0.82))
	draw_circle(center, radius * 0.62, iris)
	draw_circle(center + Vector2(radius * 0.18, -radius * 0.22), radius * 0.22, Color.WHITE)
	if angry:
		draw_line(center + Vector2(-radius * 1.2, -radius * 1.25), center + Vector2(radius * 1.0, -radius * 0.60), Color(0.05, 0.025, 0.02), 2.0)

func _draw_hd2d_rim(center: Vector2, radius: float, col: Color) -> void:
	draw_arc(center, radius, -2.35, -0.80, 22, col, 2.5)
	draw_arc(center + Vector2(1, -1), radius * 0.66, -2.40, -1.15, 18, Color(col.r, col.g, col.b, col.a * 0.65), 1.5)

func _draw_monster_mouse(pos: Vector2, sz: float, flash: bool) -> void:
	var body: Color = Color(0.55, 0.42, 0.32) if not flash else Color.WHITE
	var belly: Color = Color(0.72, 0.6, 0.5) if not flash else Color(0.95, 0.95, 0.95)
	var outline: Color = Color(0.08, 0.045, 0.04, 0.88)
	# Body (oval-ish)
	_draw_hd2d_outline_circle(pos, sz, body, outline)
	draw_circle(pos + Vector2(0, 3), sz * 0.6, belly)
	# Ears
	_draw_hd2d_outline_circle(pos + Vector2(-sz * 0.6, -sz * 0.7), sz * 0.35, body, outline, 2.0)
	_draw_hd2d_outline_circle(pos + Vector2(sz * 0.6, -sz * 0.7), sz * 0.35, body, outline, 2.0)
	draw_circle(pos + Vector2(-sz * 0.6, -sz * 0.7), sz * 0.2, Color(0.9, 0.65, 0.6))
	draw_circle(pos + Vector2(sz * 0.6, -sz * 0.7), sz * 0.2, Color(0.9, 0.65, 0.6))
	# Eyes
	_draw_hd2d_eye(pos + Vector2(-4, -4), 3.0, Color(0.25, 0.42, 0.95))
	_draw_hd2d_eye(pos + Vector2(4, -4), 3.0, Color(0.25, 0.42, 0.95))
	# Nose
	draw_circle(pos + Vector2(0, 2), 2, Color(0.9, 0.5, 0.5))
	# Tail
	draw_line(pos + Vector2(sz * 0.7, 4), pos + Vector2(sz * 1.3, -6), outline, 4)
	draw_line(pos + Vector2(sz * 0.7, 4), pos + Vector2(sz * 1.3, -6), body, 2)
	_draw_hd2d_rim(pos, sz * 0.92, Color(1.0, 0.86, 0.60, 0.35))

func _draw_monster_wolf(pos: Vector2, sz: float, flash: bool) -> void:
	var body: Color = Color(0.35, 0.35, 0.45) if not flash else Color.WHITE
	var fur: Color = Color(0.5, 0.5, 0.6) if not flash else Color(0.95, 0.95, 0.95)
	var outline: Color = Color(0.025, 0.03, 0.05, 0.9)
	# Body (elongated)
	_draw_hd2d_outline_circle(pos + Vector2(-4, 0), sz * 0.9, body, outline)
	_draw_hd2d_outline_circle(pos + Vector2(6, 0), sz * 0.75, body, outline, 2.5)
	# Head
	_draw_hd2d_outline_circle(pos + Vector2(sz * 0.6, -sz * 0.3), sz * 0.55, fur, outline, 2.5)
	# Ears (pointed)
	var ear_base: Vector2 = pos + Vector2(sz * 0.6, -sz * 0.3)
	draw_line(ear_base + Vector2(-8, -sz * 0.3), ear_base + Vector2(-12, -sz * 0.8), outline, 7)
	draw_line(ear_base + Vector2(8, -sz * 0.3), ear_base + Vector2(12, -sz * 0.8), outline, 7)
	draw_line(ear_base + Vector2(-8, -sz * 0.3), ear_base + Vector2(-12, -sz * 0.8), body, 4)
	draw_line(ear_base + Vector2(8, -sz * 0.3), ear_base + Vector2(12, -sz * 0.8), body, 4)
	# Eyes (menacing)
	_draw_hd2d_eye(ear_base + Vector2(-5, 2), 3.5, Color(0.95, 0.7, 0.1), true)
	_draw_hd2d_eye(ear_base + Vector2(5, 2), 3.5, Color(0.95, 0.7, 0.1), true)
	# Snout
	_draw_hd2d_outline_circle(ear_base + Vector2(0, 8), 4, Color(0.2, 0.2, 0.25), outline, 1.4)
	# Tail
	draw_line(pos + Vector2(-sz * 0.8, -2), pos + Vector2(-sz * 1.4, -sz * 0.5), outline, 7)
	draw_line(pos + Vector2(-sz * 0.8, -2), pos + Vector2(-sz * 1.4, -sz * 0.5), fur, 4)
	_draw_hd2d_rim(pos + Vector2(1, -2), sz * 0.9, Color(0.72, 0.84, 1.0, 0.36))

func _draw_monster_goblin(pos: Vector2, sz: float, flash: bool) -> void:
	var body: Color = Color(0.25, 0.6, 0.25) if not flash else Color.WHITE
	var skin: Color = Color(0.4, 0.75, 0.35) if not flash else Color(0.95, 0.95, 0.95)
	var outline: Color = Color(0.025, 0.08, 0.025, 0.92)
	# Body
	_draw_hd2d_outline_circle(pos + Vector2(0, 4), sz * 0.8, body, outline)
	# Head (big relative to body)
	_draw_hd2d_outline_circle(pos + Vector2(0, -sz * 0.4), sz * 0.7, skin, outline)
	# Ears (pointy, wide)
	draw_line(pos + Vector2(-sz * 0.5, -sz * 0.4), pos + Vector2(-sz * 1.1, -sz * 0.2), outline, 8)
	draw_line(pos + Vector2(sz * 0.5, -sz * 0.4), pos + Vector2(sz * 1.1, -sz * 0.2), outline, 8)
	draw_line(pos + Vector2(-sz * 0.5, -sz * 0.4), pos + Vector2(-sz * 1.1, -sz * 0.2), skin, 5)
	draw_line(pos + Vector2(sz * 0.5, -sz * 0.4), pos + Vector2(sz * 1.1, -sz * 0.2), skin, 5)
	# Eyes (big yellow)
	_draw_hd2d_eye(pos + Vector2(-5, -sz * 0.45), 4, Color(1.0, 0.9, 0.2), true)
	_draw_hd2d_eye(pos + Vector2(5, -sz * 0.45), 4, Color(1.0, 0.9, 0.2), true)
	# Mouth (fangs)
	draw_line(pos + Vector2(-3, -sz * 0.2), pos + Vector2(-2, -sz * 0.1), Color.WHITE, 2)
	draw_line(pos + Vector2(3, -sz * 0.2), pos + Vector2(2, -sz * 0.1), Color.WHITE, 2)
	draw_line(pos + Vector2(-sz * 0.45, sz * 0.18), pos + Vector2(sz * 0.45, sz * 0.18), Color(0.78, 0.62, 0.18), 3)
	_draw_hd2d_rim(pos + Vector2(0, -sz * 0.25), sz * 0.72, Color(0.78, 1.0, 0.44, 0.32))

func _draw_monster_skeleton(pos: Vector2, sz: float, flash: bool) -> void:
	var bone: Color = Color(0.85, 0.82, 0.75) if not flash else Color.WHITE
	var dark: Color = Color(0.2, 0.18, 0.15) if not flash else Color(0.7, 0.7, 0.7)
	var outline: Color = Color(0.06, 0.055, 0.05, 0.92)
	# Ribcage body
	_draw_hd2d_outline_circle(pos + Vector2(0, 4), sz * 0.7, bone, outline)
	# Ribs
	for i: int in range(3):
		var ry: float = pos.y + 2 + i * 5
		draw_line(Vector2(pos.x - sz * 0.4, ry), Vector2(pos.x + sz * 0.4, ry), dark, 2)
	# Skull
	_draw_hd2d_outline_circle(pos + Vector2(0, -sz * 0.55), sz * 0.6, bone, outline)
	# Eye sockets (dark voids)
	draw_circle(pos + Vector2(-5, -sz * 0.6), 4, dark)
	draw_circle(pos + Vector2(5, -sz * 0.6), 4, dark)
	# Eye glow
	draw_circle(pos + Vector2(-5, -sz * 0.6), 4.5, Color(0.95, 0.12, 0.12, 0.22))
	draw_circle(pos + Vector2(5, -sz * 0.6), 4.5, Color(0.95, 0.12, 0.12, 0.22))
	draw_circle(pos + Vector2(-5, -sz * 0.6), 2, Color(1.0, 0.2, 0.2))
	draw_circle(pos + Vector2(5, -sz * 0.6), 2, Color(1.0, 0.2, 0.2))
	# Jaw
	draw_line(pos + Vector2(-6, -sz * 0.35), pos + Vector2(6, -sz * 0.35), bone, 3)
	# Teeth
	for t: int in range(4):
		var tx: float = pos.x - 5 + t * 3.5
		draw_line(Vector2(tx, pos.y - sz * 0.35), Vector2(tx, pos.y - sz * 0.28), bone, 1.5)
	draw_line(pos + Vector2(-sz * 0.55, 8), pos + Vector2(-sz * 1.05, -sz * 0.15), outline, 4)
	draw_line(pos + Vector2(sz * 0.55, 8), pos + Vector2(sz * 1.05, -sz * 0.15), outline, 4)
	draw_line(pos + Vector2(-sz * 0.55, 8), pos + Vector2(-sz * 1.05, -sz * 0.15), bone, 2.5)
	draw_line(pos + Vector2(sz * 0.55, 8), pos + Vector2(sz * 1.05, -sz * 0.15), bone, 2.5)
	_draw_hd2d_rim(pos + Vector2(0, -sz * 0.48), sz * 0.6, Color(0.80, 0.95, 1.0, 0.35))

func _draw_monster_spider(pos: Vector2, sz: float, flash: bool) -> void:
	var body: Color = Color(0.15, 0.1, 0.18) if not flash else Color.WHITE
	var leg_color: Color = Color(0.25, 0.18, 0.28) if not flash else Color(0.9, 0.9, 0.9)
	var outline: Color = Color(0.02, 0.01, 0.025, 0.92)
	# Abdomen (back)
	_draw_hd2d_outline_circle(pos + Vector2(0, 6), sz * 0.9, body, outline)
	# Thorax (front)
	_draw_hd2d_outline_circle(pos + Vector2(0, -4), sz * 0.6, body, outline, 2.4)
	# Legs (8 of them)
	for i: int in range(4):
		var angle_l: float = -0.4 - i * 0.35
		var angle_r: float = 0.4 + i * 0.35
		var leg_len: float = sz * 1.5
		# Left legs
		var knee_l: Vector2 = pos + Vector2(cos(angle_l) * leg_len * 0.5, sin(angle_l) * leg_len * 0.3 - 4)
		var foot_l: Vector2 = knee_l + Vector2(-leg_len * 0.4, leg_len * 0.5)
		draw_line(pos + Vector2(-sz * 0.4, -2 + i * 3), knee_l, outline, 4)
		draw_line(knee_l, foot_l, outline, 4)
		draw_line(pos + Vector2(-sz * 0.4, -2 + i * 3), knee_l, leg_color, 2)
		draw_line(knee_l, foot_l, leg_color, 2)
		# Right legs
		var knee_r: Vector2 = pos + Vector2(cos(angle_r) * leg_len * 0.5, sin(angle_r) * leg_len * 0.3 - 4)
		var foot_r: Vector2 = knee_r + Vector2(leg_len * 0.4, leg_len * 0.5)
		draw_line(pos + Vector2(sz * 0.4, -2 + i * 3), knee_r, outline, 4)
		draw_line(knee_r, foot_r, outline, 4)
		draw_line(pos + Vector2(sz * 0.4, -2 + i * 3), knee_r, leg_color, 2)
		draw_line(knee_r, foot_r, leg_color, 2)
	# Eyes (multiple, creepy)
	var eye_color: Color = Color(0.9, 0.1, 0.1) if not flash else Color(1.0, 0.5, 0.5)
	draw_circle(pos + Vector2(-4, -7), 2.5, eye_color)
	draw_circle(pos + Vector2(4, -7), 2.5, eye_color)
	draw_circle(pos + Vector2(-7, -5), 2, eye_color)
	draw_circle(pos + Vector2(7, -5), 2, eye_color)
	draw_circle(pos + Vector2(-2, -9), 1.5, eye_color)
	draw_circle(pos + Vector2(2, -9), 1.5, eye_color)
	draw_arc(pos + Vector2(0, 5), sz * 0.55, 0.55, 2.55, 16, Color(0.75, 0.2, 0.95, 0.42), 2.5)
	# Fangs
	draw_line(pos + Vector2(-2, -2), pos + Vector2(-3, 5), Color.WHITE, 1.5)
	draw_line(pos + Vector2(2, -2), pos + Vector2(3, 5), Color.WHITE, 1.5)
	_draw_hd2d_rim(pos + Vector2(0, 3), sz * 0.82, Color(0.9, 0.35, 1.0, 0.32))

func _draw_monster_ogre(pos: Vector2, sz: float, flash: bool) -> void:
	var body: Color = Color(0.5, 0.38, 0.28) if not flash else Color.WHITE
	var skin: Color = Color(0.6, 0.48, 0.35) if not flash else Color(0.95, 0.95, 0.95)
	var outline: Color = Color(0.08, 0.045, 0.025, 0.92)
	# Big body
	_draw_hd2d_outline_circle(pos + Vector2(0, 6), sz, body, outline)
	# Belly
	draw_circle(pos + Vector2(0, 10), sz * 0.7, skin)
	# Head (small for body)
	_draw_hd2d_outline_circle(pos + Vector2(0, -sz * 0.6), sz * 0.5, skin, outline)
	# Brow ridge
	draw_line(pos + Vector2(-sz * 0.35, -sz * 0.75), pos + Vector2(sz * 0.35, -sz * 0.75), Color(0.4, 0.3, 0.2), 4)
	# Eyes (small, angry)
	_draw_hd2d_eye(pos + Vector2(-6, -sz * 0.65), 3.5, Color(0.9, 0.3, 0.1), true)
	_draw_hd2d_eye(pos + Vector2(6, -sz * 0.65), 3.5, Color(0.9, 0.3, 0.1), true)
	# Tusks
	draw_line(pos + Vector2(-6, -sz * 0.4), pos + Vector2(-8, -sz * 0.55), Color(0.9, 0.85, 0.7), 3)
	draw_line(pos + Vector2(6, -sz * 0.4), pos + Vector2(8, -sz * 0.55), Color(0.9, 0.85, 0.7), 3)
	# Arms
	draw_line(pos + Vector2(-sz * 0.8, -4), pos + Vector2(-sz * 1.1, sz * 0.4), outline, 9)
	draw_line(pos + Vector2(sz * 0.8, -4), pos + Vector2(sz * 1.1, sz * 0.4), outline, 9)
	draw_line(pos + Vector2(-sz * 0.8, -4), pos + Vector2(-sz * 1.1, sz * 0.4), body, 6)
	draw_line(pos + Vector2(sz * 0.8, -4), pos + Vector2(sz * 1.1, sz * 0.4), body, 6)
	# Fists
	_draw_hd2d_outline_circle(pos + Vector2(-sz * 1.1, sz * 0.4), 7, skin, outline, 2.0)
	_draw_hd2d_outline_circle(pos + Vector2(sz * 1.1, sz * 0.4), 7, skin, outline, 2.0)
	draw_line(pos + Vector2(-sz * 0.55, sz * 0.38), pos + Vector2(sz * 0.55, sz * 0.38), Color(0.62, 0.18, 0.08), 4)
	_draw_hd2d_rim(pos + Vector2(0, 4), sz * 0.98, Color(1.0, 0.74, 0.42, 0.34))

func _draw_monster_wraith(pos: Vector2, sz: float, flash: bool) -> void:
	var cloak: Color = Color(0.2, 0.08, 0.35, 0.8) if not flash else Color(1.0, 1.0, 1.0, 0.9)
	var inner: Color = Color(0.35, 0.15, 0.55, 0.6) if not flash else Color(0.9, 0.9, 0.9, 0.8)
	var outline: Color = Color(0.03, 0.01, 0.06, 0.72)
	# Wispy body (layered transparent circles for ghostly effect)
	draw_circle(pos + Vector2(0, 8), sz * 1.08, outline)
	draw_circle(pos + Vector2(0, 8), sz * 1.0, Color(cloak.r, cloak.g, cloak.b, 0.3))
	draw_circle(pos + Vector2(0, 4), sz * 0.85, cloak)
	draw_circle(pos + Vector2(0, 0), sz * 0.7, inner)
	# Hood
	_draw_hd2d_outline_circle(pos + Vector2(0, -sz * 0.35), sz * 0.55, cloak, outline, 2.0)
	# Eyes (glowing)
	draw_circle(pos + Vector2(-5, -sz * 0.3), 7, Color(0.4, 0.85, 1.0, 0.22))
	draw_circle(pos + Vector2(5, -sz * 0.3), 7, Color(0.4, 0.85, 1.0, 0.22))
	draw_circle(pos + Vector2(-5, -sz * 0.3), 4, Color(0.6, 0.9, 1.0))
	draw_circle(pos + Vector2(5, -sz * 0.3), 4, Color(0.6, 0.9, 1.0))
	draw_circle(pos + Vector2(-5, -sz * 0.3), 2, Color.WHITE)
	draw_circle(pos + Vector2(5, -sz * 0.3), 2, Color.WHITE)
	# Wispy tendrils at bottom
	for i: int in range(5):
		var tx: float = pos.x - 12 + i * 6
		var length: float = sz * 0.6 + sin(game_time * 3.0 + i) * 4.0
		draw_line(Vector2(tx, pos.y + sz * 0.6), Vector2(tx + sin(game_time * 2.0 + i) * 5, pos.y + sz * 0.6 + length), Color(cloak.r, cloak.g, cloak.b, 0.4), 2)
	draw_arc(pos + Vector2(0, -2), sz * 0.9, -2.6, -0.4, 28, Color(0.75, 0.48, 1.0, 0.42), 3)

func _draw_monster_demon(pos: Vector2, sz: float, flash: bool) -> void:
	var body: Color = Color(0.6, 0.08, 0.08) if not flash else Color.WHITE
	var skin: Color = Color(0.75, 0.15, 0.1) if not flash else Color(0.95, 0.95, 0.95)
	var outline: Color = Color(0.08, 0.005, 0.005, 0.94)
	# Body (muscular)
	_draw_hd2d_outline_circle(pos + Vector2(0, 4), sz * 0.9, body, outline)
	_draw_hd2d_outline_circle(pos + Vector2(0, -2), sz * 0.75, skin, outline, 2.4)
	# Head
	_draw_hd2d_outline_circle(pos + Vector2(0, -sz * 0.55), sz * 0.5, skin, outline)
	# Horns
	draw_line(pos + Vector2(-sz * 0.3, -sz * 0.7), pos + Vector2(-sz * 0.5, -sz * 1.2), outline, 7)
	draw_line(pos + Vector2(sz * 0.3, -sz * 0.7), pos + Vector2(sz * 0.5, -sz * 1.2), outline, 7)
	draw_line(pos + Vector2(-sz * 0.3, -sz * 0.7), pos + Vector2(-sz * 0.5, -sz * 1.2), Color(0.2, 0.15, 0.1), 4)
	draw_line(pos + Vector2(sz * 0.3, -sz * 0.7), pos + Vector2(sz * 0.5, -sz * 1.2), Color(0.2, 0.15, 0.1), 4)
	# Eyes (fiery)
	draw_circle(pos + Vector2(-6, -sz * 0.55), 8, Color(1.0, 0.22, 0.0, 0.25))
	draw_circle(pos + Vector2(6, -sz * 0.55), 8, Color(1.0, 0.22, 0.0, 0.25))
	draw_circle(pos + Vector2(-6, -sz * 0.55), 4, Color(1.0, 0.6, 0.0))
	draw_circle(pos + Vector2(6, -sz * 0.55), 4, Color(1.0, 0.6, 0.0))
	draw_circle(pos + Vector2(-6, -sz * 0.55), 2, Color(1.0, 0.95, 0.3))
	draw_circle(pos + Vector2(6, -sz * 0.55), 2, Color(1.0, 0.95, 0.3))
	# Wings (bat-like)
	var wing_color: Color = Color(0.4, 0.02, 0.02, 0.7) if not flash else Color(0.9, 0.9, 0.9, 0.8)
	# Left wing
	draw_colored_polygon(PackedVector2Array([pos + Vector2(-sz * 0.55, -sz * 0.15), pos + Vector2(-sz * 1.55, -sz * 0.9), pos + Vector2(-sz * 1.35, sz * 0.12)]), Color(outline.r, outline.g, outline.b, 0.75))
	draw_colored_polygon(PackedVector2Array([pos + Vector2(sz * 0.55, -sz * 0.15), pos + Vector2(sz * 1.55, -sz * 0.9), pos + Vector2(sz * 1.35, sz * 0.12)]), Color(outline.r, outline.g, outline.b, 0.75))
	draw_colored_polygon(PackedVector2Array([pos + Vector2(-sz * 0.6, -sz * 0.2), pos + Vector2(-sz * 1.5, -sz * 0.8), pos + Vector2(-sz * 1.3, sz * 0.1)]), wing_color)
	draw_colored_polygon(PackedVector2Array([pos + Vector2(sz * 0.6, -sz * 0.2), pos + Vector2(sz * 1.5, -sz * 0.8), pos + Vector2(sz * 1.3, sz * 0.1)]), wing_color)
	draw_line(pos + Vector2(-sz * 0.6, -sz * 0.2), pos + Vector2(-sz * 1.5, -sz * 0.8), wing_color, 3)
	draw_line(pos + Vector2(-sz * 1.5, -sz * 0.8), pos + Vector2(-sz * 1.3, sz * 0.1), wing_color, 2)
	draw_line(pos + Vector2(-sz * 0.6, -sz * 0.2), pos + Vector2(-sz * 1.3, sz * 0.1), wing_color, 2)
	# Right wing
	draw_line(pos + Vector2(sz * 0.6, -sz * 0.2), pos + Vector2(sz * 1.5, -sz * 0.8), wing_color, 3)
	draw_line(pos + Vector2(sz * 1.5, -sz * 0.8), pos + Vector2(sz * 1.3, sz * 0.1), wing_color, 2)
	draw_line(pos + Vector2(sz * 0.6, -sz * 0.2), pos + Vector2(sz * 1.3, sz * 0.1), wing_color, 2)
	# Tail
	draw_line(pos + Vector2(0, sz * 0.7), pos + Vector2(-sz * 0.8, sz * 1.0), outline, 6)
	draw_line(pos + Vector2(0, sz * 0.7), pos + Vector2(-sz * 0.8, sz * 1.0), body, 3)
	_draw_hd2d_outline_circle(pos + Vector2(-sz * 0.8, sz * 1.0), 4, body, outline, 1.4)
	_draw_hd2d_rim(pos + Vector2(0, -2), sz * 0.88, Color(1.0, 0.58, 0.22, 0.40))

func _draw_monster_boss(pos: Vector2, sz: float, flash: bool) -> void:
	var body: Color = Color(0.12, 0.5, 0.12) if not flash else Color.WHITE
	var skin: Color = Color(0.2, 0.65, 0.2) if not flash else Color(0.95, 0.95, 0.95)
	var armor: Color = Color(0.4, 0.3, 0.15) if not flash else Color(0.85, 0.85, 0.85)
	var outline: Color = Color(0.015, 0.06, 0.015, 0.95)
	# Large body
	_draw_hd2d_outline_circle(pos + Vector2(0, 8), sz * 0.95, body, outline, 4.0)
	# Armor plate
	_draw_hd2d_outline_circle(pos + Vector2(0, 2), sz * 0.7, armor, Color(0.12, 0.08, 0.03, 0.9), 2.5)
	# Head
	_draw_hd2d_outline_circle(pos + Vector2(0, -sz * 0.5), sz * 0.55, skin, outline, 3.0)
	# Crown / helm
	draw_rect(Rect2(pos + Vector2(-sz * 0.44, -sz * 0.94), Vector2(sz * 0.88, sz * 0.32)), Color(0.12, 0.08, 0.02, 0.85))
	draw_rect(Rect2(pos + Vector2(-sz * 0.4, -sz * 0.9), Vector2(sz * 0.8, sz * 0.25)), Color(0.85, 0.7, 0.1))
	# Crown spikes
	for i: int in range(5):
		var cx: float = pos.x - sz * 0.3 + i * (sz * 0.15)
		draw_line(Vector2(cx, pos.y - sz * 0.9), Vector2(cx, pos.y - sz * 1.15), Color(0.9, 0.75, 0.1), 3)
	# Menacing eyes
	draw_circle(pos + Vector2(-8, -sz * 0.5), 10, Color(1.0, 0.12, 0.05, 0.22))
	draw_circle(pos + Vector2(8, -sz * 0.5), 10, Color(1.0, 0.12, 0.05, 0.22))
	draw_circle(pos + Vector2(-8, -sz * 0.5), 5, Color(1.0, 0.2, 0.1))
	draw_circle(pos + Vector2(8, -sz * 0.5), 5, Color(1.0, 0.2, 0.1))
	draw_circle(pos + Vector2(-8, -sz * 0.5), 2.5, Color(1.0, 0.9, 0.2))
	draw_circle(pos + Vector2(8, -sz * 0.5), 2.5, Color(1.0, 0.9, 0.2))
	# Tusks
	draw_line(pos + Vector2(-8, -sz * 0.3), pos + Vector2(-12, -sz * 0.15), Color(0.9, 0.9, 0.8), 3.5)
	draw_line(pos + Vector2(8, -sz * 0.3), pos + Vector2(12, -sz * 0.15), Color(0.9, 0.9, 0.8), 3.5)
	# Arms with gauntlets
	draw_line(pos + Vector2(-sz * 0.7, 0), pos + Vector2(-sz * 1.2, sz * 0.5), outline, 12)
	draw_line(pos + Vector2(sz * 0.7, 0), pos + Vector2(sz * 1.2, sz * 0.5), outline, 12)
	draw_line(pos + Vector2(-sz * 0.7, 0), pos + Vector2(-sz * 1.2, sz * 0.5), body, 8)
	draw_line(pos + Vector2(sz * 0.7, 0), pos + Vector2(sz * 1.2, sz * 0.5), body, 8)
	_draw_hd2d_outline_circle(pos + Vector2(-sz * 1.2, sz * 0.5), 10, armor, outline, 2.5)
	_draw_hd2d_outline_circle(pos + Vector2(sz * 1.2, sz * 0.5), 10, armor, outline, 2.5)
	# Weapon (big club)
	draw_line(pos + Vector2(sz * 1.2, sz * 0.5), pos + Vector2(sz * 1.4, -sz * 0.3), Color(0.3, 0.2, 0.1), 6)
	draw_circle(pos + Vector2(sz * 1.4, -sz * 0.3), 12, Color(0.35, 0.25, 0.12))
	_draw_hd2d_rim(pos + Vector2(0, 0), sz * 0.98, Color(1.0, 0.86, 0.20, 0.42))

func _draw_gold_drops() -> void:
	for drop: Dictionary in gold_drops:
		var pulse: float = 0.8 + 0.2 * sin(drop.age * 6.0)
		draw_circle(drop.pos, 8 * pulse, Color(1.0, 0.85, 0.1))
		draw_circle(drop.pos, 4 * pulse, Color(1.0, 0.95, 0.5))

func _draw_effects() -> void:
	for p: Dictionary in particles:
		if p.kind != "text" and not bool(game_settings.show_particles):
			continue
		var t: float = p.age / p.life
		var color: Color = p.color
		color.a = 1.0 - t
		if p.kind == "text":
			var font_size: int = 28
			if p.text == "DODGE":
				color = Color(0.4, 0.9, 1.0, 1.0 - t)
				font_size = 22
			elif p.text_kind == "enemy":
				color = Color(1.0, 0.3, 0.3, 1.0 - t)
			elif p.text_kind == "crit":
				color = Color(1.0, 0.85, 0.0, 1.0 - t)
				font_size = 34
			draw_string(ThemeDB.fallback_font, p.pos, p.text, HORIZONTAL_ALIGNMENT_CENTER, -1, font_size, color)
		elif p.kind == "ring":
			draw_arc(p.pos, p.radius * (0.3 + t * 0.7), 0, TAU, 72, color, 5 * (1.0 - t))
		elif p.kind == "impact_star":
			var r: float = p.radius * (1.0 + t * 1.1)
			var angle: float = p.angle + t * 0.2
			for i: int in range(4):
				var a: float = angle + i * PI * 0.5
				var tip: Vector2 = p.pos + Vector2(cos(a), sin(a)) * r
				var base_a: Vector2 = p.pos + Vector2(cos(a + 0.24), sin(a + 0.24)) * (r * 0.28)
				var base_b: Vector2 = p.pos + Vector2(cos(a - 0.24), sin(a - 0.24)) * (r * 0.28)
				draw_colored_polygon(PackedVector2Array([tip, base_a, base_b]), color)
		elif p.kind == "crescent":
			var outer: float = p.radius * (0.45 + t * 0.65)
			var inner: float = outer * 0.72
			var arc_start: float = p.angle + t * p.spin
			var arc_end: float = arc_start + p.arc_span
			draw_arc(p.pos, outer, arc_start, arc_end, 26, color, 6 * (1.0 - t))
			var inner_col: Color = color
			inner_col.a *= 0.6
			draw_arc(p.pos, inner, arc_start, arc_end, 22, inner_col, 2.5 * (1.0 - t))
		else:
			draw_circle(p.pos, p.size * (1.0 - t * 0.5), color)
	if bool(game_settings.show_particles):
		for s: Dictionary in slashes:
			var t: float = s.age / s.life
			var color: Color = s.color
			color.a = 1.0 - t
			var arc_start: float = s.angle + t * 0.45
			draw_arc(s.pos, s.radius + t * 28.0, arc_start, arc_start + PI * 0.9 * hero.facing, 24, color, 8 * (1.0 - t))
			var glow: Color = color
			glow.a *= 0.45
			draw_arc(s.pos, s.radius + t * 34.0, arc_start - 0.05, arc_start + PI * 0.9 * hero.facing + 0.05, 24, glow, 12 * (1.0 - t))


# ══════════════════════════════════════════════════════════════════════════════
# SPAWNERS
# ══════════════════════════════════════════════════════════════════════════════

func _spawn_damage_text(pos: Vector2, text: String, kind: String) -> void:
	if not bool(game_settings.show_damage_numbers):
		return
	particles.append({
		"kind": "text", "pos": pos,
		"vel": Vector2(randf_range(-18, 18), -65),
		"age": 0.0, "life": 0.82,
		"text": text, "text_kind": kind,
		"color": Color(1.0, 0.82, 0.22) if kind == "skill" else Color.WHITE,
		"size": 1.0, "radius": 0.0,
	})

func _spawn_sparks(pos: Vector2, count: int, color: Color) -> void:
	for i: int in range(count):
		var angle: float = randf() * TAU
		particles.append({
			"kind": "spark",
			"pos": pos + Vector2(cos(angle), sin(angle)) * randf_range(8, 28),
			"vel": Vector2(cos(angle), sin(angle)) * randf_range(95, 280),
			"age": 0.0, "life": randf_range(0.34, 0.82),
			"text": "", "text_kind": "",
			"color": color,
			"size": randf_range(4, 10), "radius": 0.0,
		})

func _spawn_ring(pos: Vector2, color: Color, radius: float) -> void:
	particles.append({
		"kind": "ring", "pos": pos, "vel": Vector2.ZERO,
		"age": 0.0, "life": 0.5,
		"text": "", "text_kind": "",
		"color": color, "size": 1.0, "radius": radius,
	})

func _spawn_slash(pos: Vector2, index: int) -> void:
	slashes.append({
		"pos": pos, "age": 0.0, "life": 0.36,
		"radius": 54.0 + index * 20.0,
		"angle": -0.9 + index * 0.48,
		"color": Color(0.75, 0.9, 1.0) if index < 2 else Color(1.0, 0.82, 0.32),
	})

func _spawn_impact_star(pos: Vector2, color: Color, radius: float) -> void:
	particles.append({
		"kind": "impact_star", "pos": pos, "vel": Vector2.ZERO,
		"age": 0.0, "life": 0.24,
		"text": "", "text_kind": "",
		"color": color, "size": 1.0, "radius": radius,
		"angle": randf() * TAU,
	})

func _spawn_crescent_wave(pos: Vector2, radius: float, color: Color) -> void:
	for i: int in range(3):
		particles.append({
			"kind": "crescent",
			"pos": pos,
			"vel": Vector2(randf_range(-22, 22), randf_range(-16, 16)),
			"age": 0.0, "life": randf_range(0.24, 0.42),
			"text": "", "text_kind": "",
			"color": color,
			"size": 1.0,
			"radius": radius * randf_range(0.72, 1.0),
			"angle": randf() * TAU,
			"arc_span": randf_range(0.8, 1.25),
			"spin": randf_range(-2.8, 2.8),
		})

func _spawn_speed_lines(from: Vector2, to: Vector2) -> void:
	var dir_vec: Vector2 = to - from
	var dir: Vector2 = dir_vec.normalized()
	for i: int in range(14):
		var t: float = i / 13.0
		var side: Vector2 = Vector2(-dir.y, dir.x) * randf_range(-70, 70)
		var pos: Vector2 = from.lerp(to, t) + side
		particles.append({
			"kind": "spark", "pos": pos,
			"vel": -dir * randf_range(160, 320),
			"age": 0.0, "life": randf_range(0.18, 0.36),
			"text": "", "text_kind": "",
			"color": Color(0.7, 0.95, 1.0),
			"size": randf_range(6, 13), "radius": 0.0,
		})
