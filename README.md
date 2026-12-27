# MIDI2Lua

[Open GitHub Pages](https://xreamm1.github.io/MIDI2Lua/) · [Original reference](https://hellohellohell0.com/midi2lua)

Independent offline implementation for your own Roblox Studio project. No affiliation with the original author. No server, tracking, external assets or package installation.

## Быстрый запуск

Скачай ZIP, распакуй и открой index.html. Все пять файлов сайта должны лежать рядом. Перетащи .mid или .midi на страницу. Открой tracks для выбора дорожек. Кнопки над списком запускают и останавливают синтезированный звук.

Включи midi88 conversion для A0–C8. По умолчанию ноты переносятся по октавам в C2–C7. Отметь use midi note lengths, use note velocity и use sustain pedal, чтобы сохранить длительности, динамику и педаль. Иначе нажатия длятся 70 мс, velocity равна 96. Ручной BPM задаёт начальный темп и пропорционально меняет всю карту темпов. По умолчанию используется темп MIDI или 120 BPM при отсутствии метаданных.

Нажми **let's go!** и **copy script**. В Roblox Studio добавь LocalScript в StarterPlayer → StarterPlayerScripts, вставь текст и запусти Play. Горячие клавиши можно менять в Keys до конца сеанса. P запускает или ставит на паузу, O останавливает, L повторяет, стрелки перематывают на 5 секунд, X закрывает окно. Перетаскивай окно за название.

## Подключение инструмента

Для проверки используется локальный тон Roblox volume_slider.ogg, до 48 голосов. Это тестовый звук. Чтобы оставить только свой инструмент, включи **use project piano only**. Этот флажок тоже входит в check/uncheck all. Если инструмент не подключён, оставь его выключенным.

В другом LocalScript подключись к событию на клиенте до начала проигрывания. Например, для проверки в Output:

```lua
local root = game:GetService("Players").LocalPlayer:WaitForChild("PlayerGui")
local piano = root:WaitForChild("MIDI2Lua"):WaitForChild("Piano")
piano.Event:Connect(function(action, key, velocity, voice, channel)
    print(action, key, velocity, voice, channel)
end)
```

В обработчике запускай голос инструмента при action == "on", останавливай его по voice при "off". key — номер MIDI, velocity — 1–127 (0 при отпускании), channel — 0–15. Ноты одного тона могут перекрываться. Педаль CC64 уже учтена в моменте выключения голоса. При перемотке текущие голоса выключаются, а звучащие на новой позиции запускаются заново. При закрытии GUI его событие уничтожается. Для повторного запуска подключись к новому событию.

## Реализация и проверка

Стандартные MIDI типа 0 и 1, PPQ и SMPTE. Тип 2 с независимыми последовательностями не поддерживается. Скрипт хранит время в миллисекундах, блоками по 256 нот. Воспроизведение привязано к os.clock(), обработка выполняется по Heartbeat. Реальная точность зависит от кадров и звукового устройства. Полностью пропущенные между кадрами ноты не воспроизводятся задним числом. Размер исходного текста, который принимает редактор Studio, может ограничивать импорт очень больших композиций.

Для проверки конвертера выполни `node test.cjs`. Node нужен только для тестов.
