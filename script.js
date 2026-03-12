/**
 * SecureType - Anti-Keylogging Keyboard System
 */

const SecureType = (function() {
    // Standard keyboard layouts
    const LAYOUTS = {
        alpha: ['Q','W','E','R','T','Y','U','I','O','P','A','S','D','F','G','H','J','K','L','Z','X','C','V','B','N','M'],
        numbers: ['1','2','3','4','5','6','7','8','9','0'],
        symbols: ['!','@','#','$','%','^','&','*','(',')','-','=','_','+','[',']','{','}',';',':',"'",'"','\\','|',',','.','<','>','/','?']
    };

    let currentMode = 'session'; // session, field, per-key
    let internalBuffer = '';
    let isCaps = false;
    let showingNumbers = false;
    
    // Mapping arrays
    let realKeys = [];
    let displayKeys = [];

    let targetEl = null;
    let containerEl = null;
    let callbacks = {};

    // --- Core Logic ---

    // Fisher-Yates Shuffle
    function shuffleArray(array) {
        let currentIndex = array.length, randomIndex;
        while (currentIndex !== 0) {
            randomIndex = Math.floor(Math.random() * currentIndex);
            currentIndex--;
            [array[currentIndex], array[randomIndex]] = [array[randomIndex], array[currentIndex]];
        }
        return array;
    }

    // Hardware blocking
    document.addEventListener('keydown', (e) => {
        // Block all physical keyboard inputs when SecureType is active
        if (containerEl && containerEl.innerHTML !== '') {
            // Allow basic navigation for accessibility if needed, otherwise block entirely for security context
            if (e.key !== 'Tab') {
                e.preventDefault();
                logThreat(`Hardware hook attempt blocked: ${e.key}`);
            }
        }
    }, true);

    // Keylogger Simulation Tracking
    document.addEventListener('mousedown', (e) => {
        if (containerEl && containerEl.contains(e.target)) {
            // Simulate mouse coordinate logging
            const x = e.clientX;
            const y = e.clientY;
            
            // Check if it's a key
            const keyEl = e.target.closest('.key');
            if (keyEl) {
                const visualValue = keyEl.textContent.trim();
                if (visualValue && visualValue.length === 1) { // Simple character
                    logThreat(`Mouse(${x}px, ${y}px) -> Capturing visible char: '${visualValue}'`);
                } else if (visualValue) {
                    logThreat(`Mouse(${x}px, ${y}px) -> Action: [${visualValue}]`);
                }
            }
        }
    });

    function logThreat(msg) {
        const panel = document.getElementById('logger-output');
        if (!panel) return;
        const entry = document.createElement('div');
        entry.className = 'log-entry capture';
        entry.textContent = `[${new Date().toISOString().split('T')[1].slice(0,-1)}] ${msg}`;
        panel.prepend(entry);
    }

    // Delay insertion for Timing Attack Resistance
    function insertWithDelay(realChar, callback) {
        const delayMs = Math.floor(Math.random() * 150) + 50; // 50-200ms
        setTimeout(() => {
            internalBuffer += realChar;
            callback();
        }, delayMs);
    }

    // --- UI Generation ---

    function generateMapping() {
        let baseSet = [];
        if (showingNumbers) {
            baseSet = [...LAYOUTS.numbers, ...LAYOUTS.symbols];
        } else {
            baseSet = [...LAYOUTS.alpha, ...LAYOUTS.numbers];
        }

        // Apply casing
        if (!isCaps && !showingNumbers) {
            baseSet = baseSet.map(c => c.length === 1 && /[A-Z]/.test(c) ? c.toLowerCase() : c);
        }

        realKeys = [...baseSet];
        displayKeys = shuffleArray([...baseSet]); // Shuffled visuals mapped 1:1 by index
    }

    function renderKeyboard() {
        if (!containerEl) return;
        
        containerEl.innerHTML = '';
        containerEl.classList.add('keyboard-container');
        
        const grid = document.createElement('div');
        grid.className = 'keyboard-grid';
        if (currentMode === 'per-key') grid.classList.add('shuffle-anim');

        // Add special keys toggle
        const capsKey = createKey(isCaps ? '⇪ CAPS (ON)' : '⇧ CAPS', 'caps', true);
        const numToggleKey = createKey(showingNumbers ? 'ABC' : '123!?', 'toggle_nums', true);
        
        grid.appendChild(capsKey);
        grid.appendChild(numToggleKey);

        // Add standard mapped keys
        // We iterate through displayKeys. The UI shows displayKeys[i].
        // But when clicked, it registers realKeys[i].
        for (let i = 0; i < displayKeys.length; i++) {
            const visual = displayKeys[i];
            const real = realKeys[i];
            
            const btn = createKey(visual, real);
            grid.appendChild(btn);
        }

        // Add controls
        const clearKey = createKey('CLEAR', 'clear', true);
        const backspaceKey = createKey('⌫ BKSP', 'backspace', true);
        const submitKey = createKey('SUBMIT', 'submit', true);
        submitKey.classList.add('special-enter');

        grid.appendChild(clearKey);
        grid.appendChild(backspaceKey);
        grid.appendChild(submitKey);

        containerEl.appendChild(grid);
    }

    function createKey(visualText, actionValue, isSpecial = false) {
        const btn = document.createElement('button');
        btn.className = 'key' + (isSpecial ? ' special' : '');
        btn.textContent = visualText;
        // Use aria-label to support screen readers securely (reading out mapped value is tricky, we read visual)
        btn.setAttribute('aria-label', visualText);
        
        // Disable default to prevent focus shift taking us away from field styling
        btn.addEventListener('mousedown', e => e.preventDefault());

        btn.addEventListener('click', () => {
            handleKeyPress(actionValue);
            
            // Per-Key mode: shuffle entire layout after EVERY character press (if it's not a modifying action)
            if (currentMode === 'per-key' && !isSpecial) {
                generateMapping();
                renderKeyboard();
            }
        });

        return btn;
    }

    function handleKeyPress(val) {
        if (val === 'caps') {
            isCaps = !isCaps;
            generateMapping();
            renderKeyboard();
            return;
        }
        if (val === 'toggle_nums') {
            showingNumbers = !showingNumbers;
            generateMapping();
            renderKeyboard();
            return;
        }
        if (val === 'clear') {
            internalBuffer = '';
            notifyChange();
            return;
        }
        if (val === 'backspace') {
            internalBuffer = internalBuffer.slice(0, -1);
            notifyChange();
            return;
        }
        if (val === 'submit') {
            if (callbacks.onComplete) {
                callbacks.onComplete(internalBuffer);
            }
            containerEl.innerHTML = '';
            return;
        }

        // Add character with timing attack delay
        insertWithDelay(val, () => {
            notifyChange();
        });
    }

    function notifyChange() {
        if (callbacks.onChange) {
            callbacks.onChange(internalBuffer);
        }
        if (targetEl) {
            // Set value but ensure standard listening extensions only see ***
            targetEl.value = '*'.repeat(internalBuffer.length);
        }
    }

    // Success Matrix animation function
    function triggerMatrixRain() {
        const rain = document.getElementById('matrixRain');
        if (!rain) return;
        rain.style.display = 'block';
        rain.innerHTML = '';
        
        for (let i = 0; i < 50; i++) {
            const drop = document.createElement('div');
            drop.className = 'matrix-drop';
            drop.textContent = String.fromCharCode(0x30A0 + Math.random() * 96);
            drop.style.left = `${Math.random() * 100}vw`;
            drop.style.animationDuration = `${Math.random() * 2 + 1}s`;
            drop.style.animationDelay = `${Math.random() * 2}s`;
            rain.appendChild(drop);
        }

        setTimeout(() => {
            rain.style.display = 'none';
            rain.innerHTML = '';
        }, 4000);
    }

    // --- Public API ---
    return {
        openSecureInput: function(config) {
            targetEl = document.querySelector(config.targetField);
            containerEl = document.querySelector(config.container || 'body');
            currentMode = config.mode || 'session';
            callbacks = {
                onComplete: config.onComplete,
                onChange: config.onChange
            };

            internalBuffer = '';
            isCaps = false;
            showingNumbers = false;
            
            // Session/Field mode initializes mapping once per open
            generateMapping();
            renderKeyboard();
            
            logThreat(`Initialized SecureType [Mode: ${currentMode}]`);
            if (targetEl) targetEl.value = '';
        },
        
        getCurrentBuffer: function() {
            return internalBuffer;
        },

        triggerMatrixRain: triggerMatrixRain
    };

})();
