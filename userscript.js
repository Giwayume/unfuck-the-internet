// ==UserScript==
// @name         Unfuck the Internet
// @namespace    Unfuck the Internet
// @version      1.0.87
// @description  Fixes annoying things about various websites on the internet
// @author       Giwayume
// @match        *://*/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
    // Websites sometimes mess with these, save them.
    const { setInterval } = window;
    const { setTimeout } = window;
    const { clearInterval } = window;

    const domain = window.location.hostname.split('.').slice(-2).join('.');

    const kebabToCamelCase = (str) => {
        const arr = str.split('-');
        const capital = arr.map((item, index) => (index ? item.charAt(0).toUpperCase() + item.slice(1).toLowerCase() : item.toLowerCase()));
        return capital.join('');
    };

    const createdStyles = [];
    const addCss = (css) => {
        const style = document.createElement('style');
        style.type = 'text/css';
        style.innerHTML = css;
        createdStyles.push(style);
        if (document.head != null) {
            document.head.appendChild(style);
        } else {
            waitFor(() => {
                const head = document.querySelector('head');
                if (head) {
                    head.appendChild(style);
                }
                return !!head;
            });
        }
        return style;
    };

    const getCssSelectorByStyles = (searchStylesString) => {
        let matchedSelector = '';
        const searchStylesSplit = searchStylesString.split(';');
        const searchRules = {};
        for (const searchStyleRule of searchStylesSplit) {
            const ruleSplit = searchStyleRule.split(':');
            const ruleName = ruleSplit[0].trim().toLowerCase();
            if (!ruleName) continue;
            const ruleValue = (`${ruleSplit[1]}`).trim();
            searchRules[ruleName] = ruleValue;
            searchRules[kebabToCamelCase(ruleName)] = ruleValue;
        }
        for (const stylesheet of [...document.styleSheets]) {
            try {
                for (const rule of stylesheet.cssRules) {
                    if (!rule.style) continue;
                    console.log(rule.selectorText);
                    let isMatchingRule = true;
                    for (const searchRule in searchRules) {
                        if (rule.style[searchRule] !== searchRules[searchRule]) {
                            isMatchingRule = false;
                            break;
                        }
                    }
                    if (isMatchingRule) {
                        matchedSelector = rule.selectorText;
                        break;
                    }
                }
            } catch (error) {
                // Could be cross origin error, ignore.
            }
        }
        return matchedSelector;
    };

    const parseQuery = (queryString) => {
        const query = {};
        const pairs = (queryString[0] === '?' ? queryString.substr(1) : queryString).split('&');
        for (let i = 0; i < pairs.length; i++) {
            const pair = pairs[i].split('=');
            query[decodeURIComponent(pair[0])] = decodeURIComponent(pair[1] || '');
        }
        return query;
    };

    const onHistoryChange = function (callback) {
        const originalPushState = History.prototype.pushState;
        const originalReplaceState = History.prototype.replaceState;
        History.prototype.pushState = function () {
            callback('push', { ...arguments });
            return originalPushState.apply(this, arguments);
        };
        History.prototype.replaceState = function () {
            callback('replace', { ...arguments });
            return originalReplaceState.apply(this, arguments);
        };
        window.addEventListener('popstate', (event) => {
            callback('pop', event);
        });
    };

    const deleteAllCookies = () => {
        const cookies = document.cookie.split(';');

        for (let i = 0; i < cookies.length; i++) {
            const cookie = cookies[i];
            const eqPos = cookie.indexOf('=');
            const name = eqPos > -1 ? cookie.substr(0, eqPos) : cookie;
            document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT`;
        }
    };

    const deleteAllIndexedDbDatabases = async () => {
        // const dbs = await window.indexedDB.databases()
        // dbs.forEach(db => { window.indexedDB.deleteDatabase(db.name) })
    };

    const waitIntervals = [];
    const waitFor = (conditionCheck, timeout) => new Promise((resolve, reject) => {
        let intervalIndex;
        waitIntervals.push(
            setInterval(() => {
                if (conditionCheck()) {
                    clearInterval(waitIntervals[intervalIndex]);
                    resolve();
                }
            }, 10),
        );
        intervalIndex = waitIntervals.length - 1;
        setTimeout(() => {
            clearInterval(waitIntervals[intervalIndex]);
            resolve();
        }, timeout || 5000);
    });

    const disablePageviewAPI = () => {
        document.addEventListener('visibilitychange', (e) => {
            e.stopImmediatePropagation();
        }, true);
        Object.defineProperty(Document.prototype, 'hidden', {
            get: function hidden() {
                return false;
            },
            enumerable: true,
            configurable: true,
        });
        Object.defineProperty(Document.prototype, 'visibilityState', {
            get: function visibilityState() {
                return 'visible';
            },
            enumerable: true,
            configurable: true,
        });
    };

    const disableScriptVideoPausing = () => {
        let isScriptPausingEnabled = false;
        let originalVideoPause = HTMLVideoElement.prototype.pause;
        HTMLVideoElement.prototype.pause = function() {
            if (!isScriptPausingEnabled) return;
        	return originalVideoPause.apply(this, arguments);
        }
        function setScriptVideoPausingEnabled(value) {
            isScriptPausingEnabled = value;
        }
        return { setScriptVideoPausingEnabled };
    };

    const blockAllPopups = () => {
        Object.defineProperty(HTMLAnchorElement.prototype, 'target', { configurable: false, writable: false, value: '_self' });
        const { setAttribute } = Element.prototype;
        function strictSetAttribute(name, value) {
            if ((name || '').toLowerCase() === 'target') return;
            return setAttribute.apply(this, arguments);
        }
        Object.defineProperty(Element.prototype, 'setAttribute', { configurable: false, writable: false, value: strictSetAttribute });
        const { getAttribute } = Element.prototype;
        function strictGetAttribute(name) {
            if ((name || '').toLowerCase() === 'target') return null;
            return getAttribute.apply(this, arguments);
        }
        Object.defineProperty(Element.prototype, 'getAttribute', { configurable: false, writable: false, value: strictGetAttribute });
        window.open = function (url) {
            console.log('Blocked open attempt', url);
        };
    };

    let entireTreeMutationObserver = null;
    const entireTreeMutationObserverCallbacks = [];
    const blockInjectedNodes = (blockDefinition = {}) => {
        if (entireTreeMutationObserver == null) {
            entireTreeMutationObserver = new MutationObserver((mutationList, observer) => {
                for (callback of entireTreeMutationObserverCallbacks) {
                    callback(mutationList, observer);
                }
            });
            entireTreeMutationObserver.observe(document.documentElement, { attributes: false, childList: true, subtree: true });
        }
        if (blockDefinition.blockContent) {
            let { blockContent } = blockDefinition;
            if (Object.prototype.toString.call(blockContent) !== '[object Array]') {
                blockContent = [blockContent];
            }
            entireTreeMutationObserverCallbacks.push((mutationList) => {
                for (mutation of mutationList) {
                    if (mutation.addedNodes) {
                        for (node of mutation.addedNodes) {
                            for (blockContentString of blockContent) {
                                if ((node.textContent || '').includes(blockContentString)) {
                                    node.remove();
                                }
                            }
                        }
                    }
                }
            });
        }
    };

    const disableConsoleManipulation = () => {
        const { console } = window;
        const noop = function () { };
        window.console = {
            assert: noop,
            clear: noop,
            count: noop,
            countReset: noop,
            debug: noop,
            dir: noop,
            dirXml: noop,
            error: noop,
            exception: noop,
            group: noop,
            groupCollapsed: noop,
            groupEnd: noop,
            info: noop,
            log: noop,
            profile: noop,
            profileEnd: noop,
            table: noop,
            time: noop,
            timeEnd: noop,
            timeLog: noop,
            timeStamp: noop,
            trace: noop,
            warn: noop,
        };
        return console;
    };

    const disableAddCssRemoval = () => {
        const _removeChild = Node.prototype.removeChild;
        Node.prototype.removeChild = function removeChild(child) {
            if (createdStyles.includes(child)) {
                return;
            }
            return _removeChild.call(this, child);
        };
        const _replaceChild = Node.prototype.replaceChild;
        Node.prototype.replaceChild = function replaceChild(newChild, oldChild) {
            if (createdStyles.includes(oldChild)) {
                return;
            }
            return _replaceChild.call(this, newChild, oldChild);
        };
        const _remove = Element.prototype.remove;
        Element.prototype.remove = function remove(child) {
            if (createdStyles.includes(self)) {
                return document.createElement('style');
            }
            return _remove.call(this);
        };
    };

    const eventPropertyNames = ['onanimationcancel', 'onanimationend', 'onanimationiteration', 'onanimationstart', 'onauxclick', 'onbeforeinput', 'onblur', 'oncanplay', 'oncanplaythrough', 'onchange', 'onclick', 'onclose', 'oncontextmenu', 'oncopy', 'oncuechange', 'oncut', 'ondblclick', 'ondrag', 'ondragend', 'ondragenter', 'ondragexit', 'ondragleave', 'ondragover', 'ondragstart', 'ondrop', 'ondurationchange', 'onemptied', 'onended', 'onerror', 'onfocus', 'onformdata', 'ongotpointercapture', 'oninput', 'oninvalid', 'onkeydown', 'onkeypress', 'onkeyup', 'onload', 'onloadeddata', 'onloadedmetadata', 'onloadend', 'onloadstart', 'onlostpointercapture', 'onmousedown', 'onmouseenter', 'onmouseleave', 'onmousemove', 'onmouseout', 'onmouseover', 'onmouseup', 'onmozfullscreenchange', 'onmozfullscreenerror', 'onpaste', 'onpause', 'onplay', 'onplaying', 'onpointercancel', 'onpointerdown', 'onpointerenter', 'onpointerleave', 'onpointermove', 'onpointerout', 'onpointerover', 'onpointerup', 'onprogress', 'onratechange', 'onreset', 'onresize', 'onscroll', 'onseeking', 'onselect', 'onselectstart', 'onstalled', 'onsubmit', 'onsuspend', 'ontimeupdate', 'ontoggle', 'ontransitioncancel', 'ontransitionend', 'ontransitionrun', 'ontransitionstart', 'onvolumechange', 'onwaiting', 'onwebkitanimationend', 'onwebkitanimationiteration', 'onwebkitanimationstart', 'onwebkittransitionend', 'onwheel'];
    const purgeEventListeners = (purgeCallback) => {
        const modifiedListenerMap = new WeakMap();
        const _addEventListener = EventTarget.prototype.addEventListener;
        EventTarget.prototype.addEventListener = function addEventListener(type, listener, useCapture) {
            const self = this;
            const originalListenerCode = listener && listener.toString();
            const callbackResult = purgeCallback(this, type.toLowerCase(), originalListenerCode);
            if (callbackResult && callbackResult.halt) {
                return;
            }
            const modifiedListener = function (e) {
                const callbackResult = purgeCallback(this, type.toLowerCase(), originalListenerCode);
                if (callbackResult) {
                    if (callbackResult.preventDefault) {
                        e.preventDefault();
                    }
                    if (callbackResult.stopPropagation) {
                        e.stopPropagation();
                    }
                }
                if (listener) {
                    return listener.call(self, e);
                }
            };
            modifiedListenerMap.set(listener, modifiedListener);
            return _addEventListener.call(this, type, modifiedListener, useCapture);
        };
        const _removeEventListener = EventTarget.prototype.removeEventListener;
        EventTarget.prototype.removeEventListener = function removeEventListener(type, listener, useCapture) {
            if (modifiedListenerMap.has(listener)) {
                listener = modifiedListenerMap.get(listener);
            }
            return _removeEventListener.call(this, type, listener, useCapture);
        };
        // let accessModifiers = {};
        // const eventPropertyMap = new WeakMap();
        // for (let propertyName of eventPropertyNames) {
        //     accessModifiers[propertyName] = {
        //         configurable: true,
        //         enumerable: true,
        //         get() {
        //             return eventPropertyMap.get(this, callback);
        //         },
        //         set(callback) {
        //             eventPropertyMap.set(this, callback);
        //         }
        //     };
        // }
        // Object.defineProperties(HTMLElement.prototype, accessModifiers);
    };

    addCss(`
        body.tp-modal-open { overflow: auto !important }
    `);

    if (false) { }

    /* -------------*\
    | | chess.com | |
    \*-------------*/

    else if (domain === 'chess.com') {
        addCss(`
        chess-board .hint[data-invalid], chess-board .capture-hint[data-invalid] { background-color: rgba(199, 66, 66, 0.56); }
        chess-board .piece[data-invalid] { filter: drop-shadow(5px 5px 0 red); }
        `), window.addEventListener('DOMContentLoaded', () => {
            let _ = null; const e = setInterval(() => { ((_ = document.querySelector('chess-board') || document.createElement('div')).querySelector('.piece.square-11')?.classList.contains('wr') || _.querySelector('.piece.square-11')?.classList.contains('br')) && (clearInterval(e), setTimeout(() => { t(); }, 500)); }, 100); function t() {
                let e = _.querySelector('.piece.square-11')?.classList.contains('wr') ? 'w' : 'b'; const t = ['wp', 'wr', 'wn', 'wb', 'wq', 'wk', 'bp', 'br', 'bn', 'bb', 'bq', 'bk']; let r = [[!1, !1, !1, !1, !1, !1, !1, !1], [!1, !1, !1, !1, !1, !1, !1, !1], [!1, !1, !1, !1, !1, !1, !1, !1], [!1, !1, !1, !1, !1, !1, !1, !1], [!1, !1, !1, !1, !1, !1, !1, !1], [!1, !1, !1, !1, !1, !1, !1, !1], [!1, !1, !1, !1, !1, !1, !1, !1], [!1, !1, !1, !1, !1, !1, !1, !1], [!1, !1, !1, !1, !1, !1, !1, !1]]; const i = [[!1, !1, !1, !1, !1, !1, !1, !1], [!1, !0, !0, !0, !0, !0, !0, !0], [!1, !0, !0, !0, !0, !0, !0, !0], [!1, !1, !1, !1, !1, !1, !1, !1], [!1, !1, !1, !1, !1, !1, !1, !1], [!1, !1, !1, !1, !1, !1, !1, !1], [!1, !1, !1, !1, !1, !1, !1, !1], [!1, !0, !0, !0, !0, !0, !0, !0], [!1, !0, !0, !0, !0, !0, !0, !0]]; let n = !1; let
                    l = null; function a() { const t = r; let a = !1; let s = !0; r = [[!1, !1, !1, !1, !1, !1, !1, !1]]; const o = []; for (let u = 1; u <= 8; u++) { const $ = [!1]; for (let c = 1; c <= 8; c++) { const f = _.querySelector(`.piece.square-${c}${u}`); f && o.push({ element: f, coordinate: { x: c, y: u } }), !!f !== t[u][c] && (a = !0), !!f !== i[u][c] && (s = !1), $.push(!!f); } r.push($); } if (a) { for (const b of (s && (e = (_ = document.querySelector('chess-board') || document.createElement('div')).querySelector('.piece.square-11')?.classList.contains('wr') ? 'w' : 'b'), o)) { const { team: x } = d(b.element); x === e && y(b.coordinate) ? b.element.setAttribute('data-invalid', !0) : b.element.removeAttribute('data-invalid'); } n = !0, clearTimeout(l), l = setTimeout(() => { n = !1; }, 400); } } function s(_, e, t) { return Math.abs(_.x - e.x) === 1 && _.y + t === e.y; } function o(_, e) { if (_.x === e.x) { if (_.y > e.y) for (let t = _.y - 1; t >= 1; t--) { if (t === e.y) return !0; if (r[t][_.x]) break; } else if (_.y < e.y) for (let i = _.y + 1; i <= 8; i++) { if (i === e.y) return !0; if (r[i][_.x]) break; } } else if (_.y === e.y) { if (_.x > e.x) for (let n = _.x - 1; n >= 1; n--) { if (n === e.x) return !0; if (r[_.y][n]) break; } else if (_.x < e.x) for (let l = _.x + 1; l <= 8; l++) { if (l === e.x) return !0; if (r[_.y][l]) break; } } return !1; } function u(_, e) { return Math.abs(_.x - e.x) === 1 && Math.abs(_.y - e.y) === 2 || Math.abs(_.x - e.x) === 2 && Math.abs(_.y - e.y) === 1; } function $(_, e) { const t = _.x < e.x ? 1 : -1; const i = _.y < e.y ? 1 : -1; for (let n = _.x + t, l = _.y + i; n >= 1 && n <= 8 && l >= 1 && l <= 8;) { if (n === e.x && l === e.y) return !0; if (r[l][n]) break; n += t, l += i; } return !1; } function c(_, e) { return o(_, e) || $(_, e); } function f(_, e) { return !!(Math.abs(_.x - e.x) <= 1 && Math.abs(_.y - e.y) <= 1); } function b(_) { if (!_) return { x: 0, y: 0 }; { const e = _.className; const t = e.indexOf('square-') + 7; const r = e.slice(t, t + 2); return { x: parseInt(r[0], 10), y: parseInt(r[1], 10) }; } } function d(_) { let e = ''; let r = ''; for (const i of _.classList) t.includes(i) && (e = i[0], r = i[1]); return { team: e, type: r }; } function y(t) { const r = _.querySelectorAll('.piece'); for (const i of r) { const { team: n, type: l } = d(i); const a = b(i); if (n != e && (l === 'p' && s(a, t, n === e ? 1 : -1) || l === 'r' && o(a, t) || l === 'n' && u(a, t) || l === 'b' && $(a, t) || l === 'q' && c(a, t) || l === 'k' && f(a, t))) return !0; } return !1; } let x = null; const q = new MutationObserver((_, e) => { clearTimeout(x), x = setTimeout(() => { n ? n = !1 : a(); }, 10); }); q.observe(_, { attributes: !0, childList: !0, subtree: !0 }), _.parentNode.addEventListener('click', () => { setTimeout(() => { const e = b(_.querySelector('.hover-square')); const t = _.querySelectorAll(`.hint, .capture-hint, .piece.square-${e.x}${e.y}`); for (const r of t) { const i = b(r); !0 === y(i) ? r.setAttribute('data-invalid', !0) : r.removeAttribute('data-invalid'); } }, 1); }), a();
            }
        });
    }

    /*---------------*\
    | | discord.com | |
    \*---------------*/

    else if (domain === 'discord.com') {
        addCss(`
            div[class*="wrapperVisible"]:has([class*="contentWrapper"] [class*="rewardHighlightWrapper"]) { display: none !important; }
        `);
        // addCss(`
        //     #app-mount > :not([class^="appAsidePanelWrapper_"]) { display: none !important; position: absolute !important; pointer-events: none !important; top: 0 !important; width: 0 !important; left: 0 !important; }
        // `);
        // let isCheckingAsidePanelAlignment = true;
        // function checkAsidePanelAlignment() {
        //     if (!isCheckingAsidePanelAlignment) return;
        //     const asidePanelWrapper = document.querySelector('div[class^="appAsidePanelWrapper_"]');
        //     const boundingRect = asidePanelWrapper?.getBoundingClientRect();
        //     if (boundingRect?.x ?? 0 < 0) {
        //         clearInterval(intervalHandle);
        //         asidePanelWrapper.style.transform = 'translateX(' + (-boundingRect.x) + 'px)';
        //         isCheckingAsidePanelAlignment = false;
        //     }
        //     requestAnimationFrame(checkAsidePanelAlignment);
        // };
        // checkAsidePanelAlignment();
        // setTimeout(() => {
        //     isCheckingAsidePanelAlignment = false;
        // }, 5000);
    }

    /* ------------------------*\
    | | docs.godotengine.org | |
    \*------------------------*/

    else if (domain === 'godotengine.org') {
        if (location.href.startsWith('https://docs.godotengine.org/en/stable/')) {
            location.href = location.href.replace('/stable/', '/3.5/');
        }
    }

    /* ----------------*\
    | | facebook.com | |
    \*----------------*/

    else if (domain === 'facebook.com') {
        if (window !== window.top) {
            return;
        }
        if (/^[\/]?$/g.test(location.pathname)) {
            location = '/messages/t/';
        }
        document.documentElement.style.setProperty('--notification-badge', 'transparent');
        document.addEventListener('DOMContentLoaded', () => {
            document.documentElement.style.setProperty('--notification-badge', 'transparent');
        });
    }

    /* ----------------------*\
    | | factschronicle.com | |
    \*----------------------*/

    else if (domain === 'factschronicle.com') {
        addCss('* { user-select: auto !important; } h1,h2,h3,h4,h5,h6,p { cursor: initial !important; }');
        const { setAttribute } = Element.prototype;
        Element.prototype.setAttribute = function (name) {
            if (name === 'unselectable') return;
            return setAttribute.apply(this, arguments);
        };
        Object.defineProperty(window, 'ai_front', { configurable: false, value: null, writable: false });
        Object.defineProperty(window, 'ai_run_scripts', { configurable: false, value: null, writable: false });
        Object.defineProperty(window, 'disableSelection', { configurable: false, value: null, writable: false });
        Object.defineProperty(document, 'oncontextmenu', { configurable: false, value: null, writable: false });
        Object.defineProperty(document, 'ondragstart', { configurable: false, value: null, writable: false });
        Object.defineProperty(document, 'onload', { configurable: false, value: null, writable: false });
        Object.defineProperty(document, 'onmousedown', { configurable: false, value: null, writable: false });
        Object.defineProperty(document, 'onkeydown', { configurable: false, value: null, writable: false });
        Object.defineProperty(document, 'onselectstart', { configurable: false, value: null, writable: false });
    }

    /* ----------------*\
    | | gogoanime.vc | |
    \*----------------*/

    else if (domain.startsWith('gogoanime')) {
        const console = disableConsoleManipulation();
        addCss('html > body ~ div { display: none !important; pointer-events: none !important; }');
        blockAllPopups();
        document.addEventListener('DOMContentLoaded', () => {
            const cdnList = document.querySelector('.anime_muti_link');
            cdnList?.querySelectorAll('a[data-video]').forEach((link) => {
                link.addEventListener('click', () => {
                    const videoLink = link.getAttribute('data-video');
                    console.log(videoLink);
                    document.querySelector('.play-video > iframe').src = videoLink;
                }, true);
            });
        });
    } else if (['fembed-hd.com', 'sbplay2.xyz', 'dood.ws'].includes(domain) || /(goload\.|gogoplay[0-9]{1,4}\.com)/.test(domain)) {
        const console = disableConsoleManipulation();
        purgeEventListeners((target, event, handler) => {
            if ((target === window || target === document) && ['mousedown', 'mouseup', 'click'].includes(event)) {
                return { halt: true };
            }
        });
        addCss('html > body ~ div { display: none !important; pointer-events: none !important; }');
        blockAllPopups();
    }

    /* --------------*\
    | | google.com | |
    \*--------------*/

    else if (domain === 'google.com') {
        if (location.hostname === 'workspace.google.com') {
            window.location = 'https://mail.google.com';
        }
        else if (location.pathname.startsWith('/search')) {
            document.addEventListener('DOMContentLoaded', () => {
                document.querySelectorAll('a[href]').forEach((link) => {
                    link.removeAttribute('onmousedown');
                });
            });
        }
    }

    /* -----------------*\
    | | instagram.com | |
    \*-----------------*/

    else if (domain === 'instagram.com') {
        sessionStorage.setItem('loggedOutCTAIsShown', '1');
        // Remove popups prompting user to login, when it's not actually necessary.
        document.addEventListener('DOMContentLoaded', () => {
            document.body.addEventListener('click', (e) => {
                const link = e.target.closest('a');
                if (link && link.hasAttribute('href') && link.getAttribute('href').startsWith('/p/')) {
                    e.preventDefault();
                    e.stopPropagation();
                    window.location.href = link.getAttribute('href');
                    const popupCheck = setInterval(() => {
                        const popup = document.querySelector('.RnEpo');
                        if (popup) {
                            setTimeout(() => {
                                document.body.style.overflow = 'auto';
                            }, 50);
                            popup.remove();
                            clearInterval(popupCheck);
                        }
                    }, 1);
                }
            });
        });
    }

    /* ----------------*\
    | | mangahere.cc | |
    \*----------------*/

    else if (domain === 'mangahere.cc') {
        const addEventListenerOriginal = EventTarget.prototype.addEventListener;
        EventTarget.prototype.addEventListener = function (type, listener) {
            if (type === 'contextmenu') {
                setTimeout(() => {
                    jQuery(this).off('contextmenu');
                }, 1);
            } else if (type === 'mouseup') {
                setTimeout(() => {
                    if (this.classList.contains('reader-main-img')) {
                        jQuery(this).off('mouseup');
                        jQuery(this).on('mouseup', (e) => {
                            if (e.button === 0) {
                                const nextPageLink = jQuery('.pager-list-left a.active').next();
                                if (nextPageLink.length > 0) {
                                    nextPageLink.click();
                                } else {
                                    window.location = jQuery('.pager-list-left a.chapter:contains(Next)').get(0).href;
                                }
                            }
                        });
                    }
                }, 1);
            }
            return addEventListenerOriginal.apply(this, arguments);
        };
    }

    /* -------------------*\
    | | mangakakalot.tv | |
    \*-------------------*/

    else if (domain === 'mangakakalot.tv') {
        document.addEventListener('DOMContentLoaded', () => {
            document.querySelectorAll('[data-src]').forEach((node) => {
                console.log(node);
                node.src = node.getAttribute('data-src');
            });
        });
    }

    /* ---------------*\
    | | netflix.com | |
    \*---------------*/

    else if (domain === 'netflix.com') {
        window.MessageChannel = undefined;
        addCss(`
        .lolomoPreview { display: none !important; }
        .previewModal--container { transform: none !important; }
        .previewModal--player_container > div { opacity: 1 !important; }
        .previewModal--info { transform: none !important; opacity: 1 !important; }
        `);
    }

    /* ---------------*\
    | | nhentai.com | |
    \*---------------*/

    else if (domain === 'nhentai.net') {
        document.cookie = 'age_verified=1; expires=Fri, 31 Dec 9999 23:59:59 GMT; path=/; SameSite=Lax';
        if (document.querySelector('#app > .age-gate')) window.location.reload();
        const styles = addCss('.reader-buttons-right { display: none !important; } html.reader #image-container.fit-both { height: auto !important; } html.reader #image-container.fit-both img { max-height: none; width: 800px; }');
        document.addEventListener('keydown', (e) => {
            if (!window.n) {
                if (e.key === 'ArrowRight') {
                    document.querySelector('.next').click();
                } else if (e.key === 'ArrowLeft') {
                    document.querySelector('.previous').click();
                }
            }
        });
        document.addEventListener('DOMContentLoaded', () => {
            if (window.n) {
                styles.remove();
            }
            document.querySelectorAll('img.lazyload').forEach((image) => {
                image.src = image.getAttribute('data-src');
                image.onerror = () => {
                    image.src = image.getAttribute('data-src');
                };
            });
            document.querySelector('#image-container a').addEventListener('click', (e) => {
                const imageRect = e.target.getBoundingClientRect();
                if (e.clientX < imageRect.left + ((imageRect.right - imageRect.left) / 4)) {
                    e.preventDefault();
                    e.stopPropagation();
                    document.querySelector('.previous').click();
                }
            });
        });
    }

    /* --------------*\
    | | piximg.net | |
    \*--------------*/

    else if (domain === 'pximg.net') {
        const { download } = parseQuery(window.location.search);
        if (download) {
            const link = document.createElement('a');
            link.download = download.split('/').pop();
            link.href = download;
            link.click();
        }
    }

    /* -------------*\
    | | pixiv.net | |
    \*-------------*/

    else if (domain === 'pixiv.net') {
        function createDownloadButton() {
            const zoomControls = document.querySelectorAll('.zoom-controls');
            console.log(zoomControls);
            for (const zoomControl of zoomControls) {
                console.log(zoomControl);
                if (!zoomControl.querySelector('.download-button')) {
                    const downloadButton = document.createElement('button');
                    downloadButton.classList.add('download-button');
                    downloadButton.style.border = 'none';
                    downloadButton.style.verticalAlign = 'middle';
                    downloadButton.style.width = downloadButton.style.height = downloadButton.style.lineHeight = '36px';
                    downloadButton.style.borderRadius = '300px';
                    downloadButton.style.backgroundColor = 'rgba(0,0,0,.4)';
                    downloadButton.style.color = 'white';
                    downloadButton.innerHTML = '&#11015;';
                    downloadButton.target = '_blank';
                    downloadButton.onclick = () => {
                        window.open(`https://i.pximg.net?download=${encodeURIComponent(document.querySelector('.zoomable-area .scaled-image').src)}`, '_blank');
                    };
                    zoomControl.appendChild(downloadButton);
                }
            }
        }
        const createDownloadDeferred = (event) => {
            const target = event.touches ? event.touches[0].target : event.target;
            if (target.closest('.manga-pages, .manga-translator-view, .work-main-image')) {
                setTimeout(() => {
                    createDownloadButton();
                }, 50);
            }
        };
        document.addEventListener('mousedown', createDownloadDeferred, true);
        document.addEventListener('touchstart', createDownloadDeferred, true);
        document.addEventListener('DOMContentLoaded', async () => {
            await waitFor(() => {
                const zoomControls = document.querySelector('.zoom-controls');
                return !!zoomControls;
            });
            createDownloadButton();
        });
    }

    /* --------------*\
    | | reddit.com | |
    \*--------------*/

    else if (domain === 'reddit.com') {
        disableAddCssRemoval();
        document.addEventListener('DOMContentLoaded', () => {
            addCss(`${getCssSelectorByStyles('background-image: linear-gradient(67.9deg,#5349da 11.74%,#b44ac0 88.14%);')} { display: none !important; }`);
            addCss(`${getCssSelectorByStyles('background-color: rgb(255, 69, 0)')} { display: none !important; }`);
            addCss('._3hna43Sh0DTnoV7v2NNc2r { display: none !important; }');
            addCss('#COIN_PURCHASE_DROPDOWN_ID { display: none !important; }');
            addCss(`${getCssSelectorByStyles('background-color: var(--newCommunityTheme-button); color: var(--newCommunityTheme-body); position: sticky; z-index: 95;')} { display: none !important; }`);
            document.querySelectorAll('[id*="vote-arrows"] > :not(button) [role="screen-reader"], [data-click-id="comments"] [role="screen-reader"]').forEach((screenReaderNode) => {
                addCss(`.${screenReaderNode.parentNode.className} > :not([role="screen-reader"]) { display: none !important; }`);
                addCss(`.${screenReaderNode.parentNode.className} .${node.querySelector('[role="screen-reader"]').className} { display: block !important; position: static !important; width: auto !important; height: auto !important; margin: 0 !important; }`);
            });
        });
    }

    /* --------------*\
    | | rule34.xxx | |
    \*--------------*/

    else if (domain === 'rule34.xxx') {
        addCss('#image { max-width: 100%; height: auto; } .thumb { width: 200px; height: 200px; } html,body,#content,#post-view,.content { overflow: visible !important; }');
        document.addEventListener('DOMContentLoaded', () => {
            document.querySelectorAll('.thumb a').forEach((link) => {
                link.target = '_blank';
            });
            document.querySelectorAll('img').forEach((img) => {
                if (img.getAttribute('data-cfsrc')) {
                    img.src = img.getAttribute('data-cfsrc');
                    img.style.display = 'block';
                    img.style.visibility = 'visible';
                }
            });
        });
    }

    /* -------------------*\
    | | techlicious.com | |
    \*-------------------*/

    else if (domain === 'techlicious.com') {
        Object.defineProperty(window, 'admrlWpJsonP', {
            configurable: false,
            writable: false,
            value: null,
        });
    }

    /* ---------------*\
    | | twitter.com | |
    \*---------------*/

    else if (domain === 'twitter.com' || domain === 'x.com') {
        window.addEventListener = null;
        (() => {
            const removeInert = (root = document) => {
                if (root.nodeType === Node.ELEMENT_NODE && root.hasAttribute("inert")) {
                    root.removeAttribute("inert");
                }

                root.querySelectorAll?.("[inert]").forEach((element) => {
                    element.removeAttribute("inert");
                });
            };

            // Remove existing inert attributes.
            removeInert();

            // Remove inert attributes added or reapplied in the future.
            const observer = new MutationObserver((mutations) => {
                for (const mutation of mutations) {
                    if (mutation.type === "attributes") {
                        mutation.target.removeAttribute("inert");
                    } else if (mutation.type === "childList") {
                        mutation.addedNodes.forEach(removeInert);
                    }
                }
            });

            observer.observe(document.documentElement, {
                subtree: true,
                childList: true,
                attributes: true,
                attributeFilter: ["inert"]
            });
        })();
    }

    /* -------------*\
    | | vimeo.com | |
    \*-------------*/

    else if (domain === 'vimeo.com') {
        disablePageviewAPI();
    }

    /* ---------------*\
    | | youtube.com | |
    \*---------------*/

    else if (domain === 'youtube.com') {
        disablePageviewAPI();
        const { setScriptVideoPausingEnabled } = disableScriptVideoPausing();
        setScriptVideoPausingEnabled(true);
        addCss(`
            ytd-rich-grid-row, .ytd-rich-grid-row { display: contents !important; max-width: none !important; }
            ytd-rich-item-renderer, .ytd-rich-item-renderer, #content.ytd-rich-item-renderer { display: content !important; flex-grow: 1 !important; width: 300px !important; margin: 5px !important; flex-shrink: 1 !important; }
            .ytd-rich-item-renderer:has(> ytd-ad-slot-renderer) { display: none !important; }
            .yt-mealbar-promo-renderer-content { display: none !important; }
            ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]) { display: none !important; }
            ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[has-paygated-featured-badge]) { display: none !important; }
            ytd-rich-section-renderer:has(ytd-mini-game-card-view-model) { display: none !important; }
            ytd-rich-section-renderer:has(ytd-brand-video-shelf-renderer) { display: none !important; }
            .ytd-statement-banner-renderer { display: none !important }
            ytd-tvfilm-offer-module-renderer { display: none !important }
            .ytWebScrimHost.ytWebScrimHostModernOverlay { display: none !important }
            .YtmBottomSheetOverlayRendererOverlayContainer { display: none !important }
        `);

        const isMobile = window.location.host.includes('m.youtube.com');

        if (!isMobile) {
            localStorage.clear();
            sessionStorage.clear();
            setInterval(() => {
                sessionStorage.clear();
                localStorage.clear();
                deleteAllCookies();
                deleteAllIndexedDbDatabases();
            }, 2000);
        }

        // Enforce high default quality settings

        let hasSetQuality = false;

        async function selectQuality(qualityButton) {
            // click the settings button on the video
            qualityButton.click();
            if (isMobile) {
                await new Promise((resolve, reject) => {
                    var checkInterval = setInterval(() => {
                        const modalQualityButton = document.querySelector('.yt-spec-bottom-sheet-layout__bottom-sheet-content cinematic-setting-component + yt-list-item-view-model');
                        if (hasSetQuality) {
                            reject();
                            clearInterval(checkInterval);
                        }
                        if (modalQualityButton) {
                            qualityButton = modalQualityButton;
                            resolve();
                            clearInterval(checkInterval);
                        }
                    }, 50);
                });
                if (hasSetQuality) return;
                const qualityItem = document.querySelector('.yt-spec-bottom-sheet-layout__bottom-sheet-content cinematic-setting-component + yt-list-item-view-model');
                console.log(qualityItem);
                qualityItem.click()
                hasSetQuality = true;
                await new Promise((resolve, reject) => {
                    var checkInterval = setInterval(() => {
                        const modalQualityButton = document.querySelector('.yt-spec-bottom-sheet-layout__bottom-sheet-content yt-list-item-view-model');
                        if (modalQualityButton && modalQualityButton.textContent.includes('p')) {
                            resolve();
                            clearInterval(checkInterval);
                        }
                    }, 50);
                });
                for (const element of document.querySelectorAll('.yt-spec-bottom-sheet-layout__bottom-sheet-content yt-list-item-view-model')) {
                    if (element.textContent.includes('Premium') || element.textContent.includes('4320p') || element.textContent.includes('2160p') || element.textContent.includes('1440')) continue;
                    element.click();
                    break;
                }
                hasSetQuality = true;
                console.log('Quality set');
            } else {
                // get all menu items
                const menuItems = document.querySelectorAll('.ytp-settings-menu .ytp-panel .ytp-menuitem');
                // click quality menu (last element as of 11/7/21)
                menuItems[menuItems.length - 1].click();
                // click first element (highest quality in quality menu)
                for (const element of document.querySelectorAll('.ytp-settings-menu .ytp-panel.ytp-quality-menu .ytp-menuitem')) {
                    if (element.textContent.includes('Premium') || element.textContent.includes('4320p') || element.textContent.includes('2160p') || element.textContent.includes('1440')) continue;
                    element.click();
                    break;
                }
            }
        }

        if (isMobile) {
            qualityButton = document.querySelector('.icon-button.player-settings-icon');
        } else {
            qualityButton = document.querySelector('.ytp-settings-button');
        }
        if ((qualityButton !== null) && (qualityButton !== undefined)) {
            console.log('[YT MAX QUALITY] Found quality button without watching for mutations, excellent news.');
            selectQuality(qualityButton);
        } else {
            function onMutation(mutations) {
                for (const { addedNodes } of mutations) {
                    for (const node of addedNodes) {
                        if (!node.tagName) continue; // not an element
                        if (node.classList.contains('ytp-settings-button')) {
                            selectQuality(node);
                            console.log('[YT MAX QUALITY] Found quality button in node, disconnecting observer.');
                            observer.disconnect();
                        } else {
                            var qualityButtons = [];
                            if (isMobile) {
                                qualityButtons = document.querySelectorAll('.icon-button.player-settings-icon');
                            } else {
                                var qualityButtons = node.getElementsByClassName('ytp-settings-button');
                            }
                            if (qualityButtons[0] !== undefined) {
                                selectQuality(qualityButtons[0]);
                                console.log('[YT MAX QUALITY] Found quality button in children, disconnecting observer.');
                                observer.disconnect();
                                return;
                            }
                        }
                    }
                }
            }
            const observer = new MutationObserver(onMutation);
            observer.observe(document, {
                childList: true,
                subtree: true,
            });
        }

        // Disable scripts on the page from pausing the video.
        // Youtube shows some advertisement overlays which are coded to pause the video when they display.
        {
            function getTimestamp() {
                let dt = new Date();
                let time = asDoubleDigit(dt.getHours()) + ':' + asDoubleDigit(dt.getMinutes()) + ':' + asDoubleDigit(dt.getSeconds());
                return time;
            }
            
            function asDoubleDigit(value) {
                return value < 10 ? '0' + value : value;
            }

            // 1. Method: Set last time active all 15 minutes to now | Does probably not help
            setTimeout(function(){window._lact = Date.now();log('Active Time Reset');}, 15000); //after 15 sec.
            setInterval(function(){window._lact = Date.now();log('Active Time Reset');}, 900000);

            //2. Method: Looks for popup and close it (only works if tab is active or when playing 'Picture-in-Picture').
            const isYTMusic = window.location.hostname === 'music.youtube.com';
            const appName = isYTMusic ? 'ytmusic-app' : 'ytd-app';
            const popupEventNodename = isYTMusic ? 'YTMUSIC-YOU-THERE-RENDERER' : 'YT-CONFIRM-DIALOG-RENDERER';  //the element that contains the confirm dialog
            const popupContainer = isYTMusic ? 'ytmusic-popup-container' : 'ytd-popup-container';
            let videoElement = document.querySelector('video');

            function listenForPopupEvent() {
                document.addEventListener('yt-popup-opened', (e) => {
                    if (e.detail.nodeName === popupEventNodename && isYTMusic) {
                        document.querySelector(popupContainer).handleClosePopupAction_();
                        videoElement.pause();
                        videoElement.play();
                    }
                });
            }
        
            listenForPopupEvent();

            function injectScript(YTNonstop, tag) {
                var node = document.getElementsByTagName(tag)[0];
                var init = document.createElement("script");
                var run = document.createElement("script");
                
                init.setAttribute("type","text/javascript");
                run.setAttribute("type","text/javascript");
                
                init.append(`YTNonstop = ${YTNonstop}()`);
                node.appendChild(init);
                
                run.append("Nonstop = YTNonstop = new YTNonstop();");
                node.appendChild(run);
                
                init.remove()
            }

            let YTNonstop = function YTNonstop(options) {
                const MutationObserver = window.MutationObserver || window.WebKitMutationObserver;
                const Nonstop = {
                    _autoSkip: null,
                    _autoLoop: null,
                    _autoClick: null,
                    getIsAutoSkip: function(){return Nonstop._autoSkip},
                    getIsAutoLoop: function(){return Nonstop._autoLoop},
                    getIsAutoClick: function(){return Nonstop._autoClick},
                    setAutoSkip: function(value){return Nonstop._autoSkip = value},
                    setAutoLoop: function(value){return Nonstop._autoLoop = value},
                    setAutoClick: function(value){return Nonstop._autoClick = value},
                };
                
                const tag = '[YT Nonstop]';
                function log(message) {
                  console.log(`${tag} ${getTimestamp()} | ${message}`);
                }
                function getTimestamp() {
                  let dt = new Date();
                  let time = asDoubleDigit(dt.getHours()) + ':' + asDoubleDigit(dt.getMinutes()) + ':' + asDoubleDigit(dt.getSeconds());
                  return time;
                }
                function asDoubleDigit(value) {
                 return value < 10 ? '0' + value : value;
                }
                
                // .getPlayerState(): -1 – unstarted, 0 – ended, 1 – playing, 2 – paused, 3 – buffering, 5 – video cued
                
                const get_YT={
                    player: () => document.getElementById("movie_player"),
                    loop: {
                        button: () => playlistLoop()[0],
             //           status: function() {
             //               return get_YT.loop.button() ? JSON.parse(get_YT.loop.button().getAttribute("aria-pressed")) : undefined
             //           }
                    }
                };
                function playlistLoop() {
                    if (window.location.hostname === 'www.youtube.com') { 
                        return[...document.querySelectorAll('div[id="playlist-action-menu"] ytd-playlist-loop-button-renderer button[aria-label]')]
                    } else 
                    if (window.location.hostname === 'music.youtube.com') { 
                        return[...document.querySelectorAll('ytmusic-player-bar > #right-controls > div[class^="right-controls-buttons"] yt-icon-button[class^="repeat"] > button[id="button"]')]
                    } else {
                        return
                    }
                }
                 //if video ended ---> skip to next video 
                const AutoPlay = () => {
                    if(Nonstop.getIsAutoSkip() == true && get_YT.player().getPlayerState() === 0) {
                        get_YT.player().setAutonav(true);
            
                        const Index = get_YT.player().getPlaylistIndex();
                        const Playlist = get_YT.player().getPlaylist();
            
            //            const Loop = document.querySelector('#playlist-action-menu ytd-playlist-loop-button-renderer #button[aria-label] > yt-icon path[d="M20,14h2v5L5.84,19.02l1.77,1.77l-1.41,1.41L1.99,18l4.21-4.21l1.41,1.41l-1.82,1.82L20,17V14z M4,7l14.21-0.02l-1.82,1.82 l1.41,1.41L22.01,6l-4.21-4.21l-1.41,1.41l1.77,1.77L2,5v6h2V7z"]');
                        const Shuffle = document.querySelector('#playlist-action-menu ytd-toggle-button-renderer #button[aria-label][aria-pressed="true"]')
            			    || document.querySelector('#playlist-action-menu ytd-toggle-button-renderer button[aria-label][aria-pressed="true"]');
            
                         /**
                         * 1. If the video is not in a playlist ---> skip to the next video
                         * 2. If the loop function is turned on in the extension popup & shuffle is turned on in YouTube ---> play a random video in the playlist
                         * 3. If only the loop function is turned on in the extension popup and the last video of the playlist is playing ---> go to the 1st video
                         * 4. If only the shuffle is turned on in YouTube ---> don't autoplay to a video outside the playlist if currently playing the last video
                         * 5. If the loop function is turned off in the extension popup ---> autoplay to the next video if the last video in the playlist is playing 
                         * If all above is not true AND/OR autoplay is turned off in the extension ---> don't autoplay to next video
                        */
            
                        if (Playlist === null || Playlist === undefined) {
                            return get_YT.player().nextVideo()
                        } 
                        if ( (Nonstop.getIsAutoLoop() && Shuffle) || Shuffle) { 
            //                const getRandomNum = () => {
            //                    const rn = Math.abs(Math.floor(Math.random() * Playlist.length));
            //                    if (rn == Index) return getRandomNum();
            //                    return rn;
            //                };
            //                get_YT.player().playVideoAt(getRandomNum());
                            return;
                        } else 
                        if (Nonstop.getIsAutoLoop()) {
                            const PlayAt = Playlist.length - 1 == Index ? 0 : Index + 1;  //go to the first video on the list if currently playing the last video on the list
                            get_YT.player().playVideoAt(PlayAt);
                            return;
            //            } else 
            //            if (Shuffle) { 
            //                return get_YT.player().setAutonav(false);
                        } else {
                            Playlist.length -1 == Index 
                                ? get_YT.player().nextVideo() 
                                : get_YT.player().playVideoAt(Index + 1)
                        }
                    }
            
                    else {
                        get_YT.player().setAutonav(false)
                    }
                };
                
                 //if paused ---> unpause
                const Autoconfirm = () => {
                    const isYTMusic = window.location.hostname === 'music.youtube.com';
                    const popupEventNodename = isYTMusic ? document.querySelector('YTMUSIC-YOU-THERE-RENDERER') : document.querySelector('YT-CONFIRM-DIALOG-RENDERER');
                    const popupContainer = isYTMusic ? document.getElementsByTagName('ytmusic-popup-container')[0] : document.getElementsByTagName('ytd-popup-container')[0];
                    const wrongPopup = isYTMusic ? undefined : document.querySelector('YT-CONFIRM-DIALOG-RENDERER #cancel-button:not([hidden])');  //make sure not wrong popup gets closed
                    const hidden = isYTMusic ? undefined : document.querySelector('ytd-popup-container[class] > .ytd-popup-container[role="dialog"][style*="display: none"]')
                    
                    if (get_YT.player() && popupEventNodename && !wrongPopup && !hidden && !isYTMusic) {
                        popupContainer.handleClosePopupAction_();
                        get_YT.player().playVideo();
                        log('YouTube Confirm Popup has been closed and video starts playing again');
                    }
                };
                
                function Run() {
                    const Play_Pause = {
                        getButton:window.document.getElementsByClassName("ytp-play-button ytp-button")[0] || window.document.getElementById("play-pause-button"),
                        config: { attributes:true, childList:true, subtree:true },
                        callback: (MutationList, Observer) => {
                            Autoconfirm();
                            AutoPlay();
                        }
                    };
                    
                    const Settings = {
                        setInterval: setInterval(() => {
                            if (window.location.href.indexOf("/watch") == -1) return;
                            try {
                                const pb_Observer = new MutationObserver(Play_Pause.callback);  //set play button observer
                                      pb_Observer.observe(Play_Pause.getButton, Play_Pause.config);
                            } catch(e) {
                                log('Could not find play button; page got reloaded');
                                window.location.reload();
                            }
                                
                                Settings.setAutonav(); //set autonav button
                                Settings.setLoop(); //set loop button
                                Settings.setError(); //set click on 'error' message
                                
                                clearInterval(Settings.setInterval)
                        }, 1000),
                        
                        setError: function() {
                            const message = document.querySelector('#player yt-playability-error-supported-renderers[hidden]')
                            const button = document.querySelector('#player #info[class*="player-error-message"] #buttons[class*="error-message"] button[aria-label]')
            
                            if (Nonstop.getIsAutoClick() == false && get_YT.loop.button() && Nonstop.getIsAutoLoop() == true && button && !message) {
                                button.click();
                                log('Clicked on 18+ message');
                            } else {
                                return;
                            }
                        },
                        
                        setAutonav: function() {
                            const on = document.querySelector('.ytp-autonav-toggle-button-container > .ytp-autonav-toggle-button[aria-checked="true"]') 
                                        || document.querySelector('#automix[role="button"][aria-pressed="true"]')
                            const off = document.querySelector('.ytp-autonav-toggle-button-container > .ytp-autonav-toggle-button[aria-checked="false"]') 
                                        || document.querySelector('#automix[role="button"][aria-pressed="false"]')
                    
                            if (Nonstop.getIsAutoSkip() == true && off) {
                                off.click();
                                log('Autoplay has been enabled');
                            } else 
                            if (Nonstop.getIsAutoSkip() == false && on) {
                                on.click();
                                log('Autoplay has been disabled');
                            } else {
                                return;
                            }
                        },
                        
                        setLoop: function() {
                            const on = document.querySelector('#playlist-action-menu ytd-playlist-loop-button-renderer #button[aria-label] > yt-icon path[d^="M20,"]')
            			|| document.querySelector('#playlist-action-menu ytd-playlist-loop-button-renderer button[aria-label] svg path[d^="M21"]')
                                       || document.querySelector('ytmusic-player-bar > #right-controls > div[class^="right-controls-buttons"] button[aria-label] svg path[d^="M21"]') //path[d^="M3"] is now M21
                            const off = document.querySelector('#playlist-action-menu ytd-playlist-loop-button-renderer #button[aria-label] > yt-icon path[d^="M21,"]')
            			 || document.querySelector('#playlist-action-menu ytd-playlist-loop-button-renderer button[aria-label] svg path[d^="M17"][d*="0ZM21"]')
                                       || document.querySelector('ytmusic-player-bar > #right-controls > div[class^="right-controls-buttons"] button[aria-label] svg path[d^="M17"][d*="0ZM21"]') //path[d^="M3"] is now M21
                            const o1f = document.querySelector('#playlist-action-menu ytd-playlist-loop-button-renderer #button[aria-label] > yt-icon path[d^="M13,"]')
            			 || document.querySelector('#playlist-action-menu ytd-playlist-loop-button-renderer button[aria-label] svg path[d^="M17"][d*="0ZM13"]')
                                        || document.querySelector('ytmusic-player-bar > #right-controls > div[class^="right-controls-buttons"] button[aria-label] svg path[d^="M17"][d*="0ZM13"]')
                            
                            if (get_YT.loop.button() && Nonstop.getIsAutoLoop() == true && off) {
                                get_YT.loop.button().click();
                                log('Playlist is been looped');
                            } else 
                            if (get_YT.loop.button() && Nonstop.getIsAutoLoop() == false && on) {
                                get_YT.loop.button().click();
                                log('Looping of playlist has been stopped');
                            } else 
                            if (get_YT.loop.button() && Nonstop.getIsAutoLoop() == false && o1f) {
                                get_YT.loop.button().click();  //this makes it impossible to loop a video if you turned 'loop playlist' off in the extension popup; you can only loop a video if 'loop playlist' is turned on
                                log('Loop Video has been disabled - you can only loop a video if Loop Playlist is turned on');
                            } else {
                                return 
                            }
                        }
                    };
                    
                    setInterval(() => {
                        yt.util && yt.util.activity && yt.util.activity.setTimestamp();
                        Settings.setLoop(); 
                        Settings.setAutonav();
                        Settings.setError()
                    }, 5000);
            
                    return Nonstop
                }
            
                 //exposing functions
                function _getSkip() {return Nonstop.getIsAutoSkip()}
                function _getLoop() {return Nonstop.getIsAutoLoop()}
                function _getClick() {return Nonstop.getIsAutoClick()}
                function _get_YT() {return get_YT}
                function YTNonstop(){
                    this.isAutoSkip = _getSkip;
                    this.isAutoLoop = _getLoop;
                    this.isAutoClick = _getClick;
                    this.get_yt = _get_YT;
                    Run()
                }
                
                 //private functions
                const eventHandler = (key, value) => {
                    switch(key) {
                        case"autoSkip": Nonstop.setAutoSkip(value);
                          break;
                        case"autoLoop": Nonstop.setAutoLoop(value);
            //            if(value !== get_YT.loop.status()) 
            //                get_YT.loop.button() && get_YT.loop.button().click();
                          break;
                        case"autoClick": Nonstop.setAutoClick(value);
                          break
                    }
                };
                addEventListener("message", (function(data) {
                        for(key in data.data) {
                            eventHandler(key, data.data[key])
                        }
                }));
                return YTNonstop
            };
            injectScript(YTNonstop,"html");
        }
    }
}());
