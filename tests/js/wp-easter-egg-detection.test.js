/**
 * WP Easter Egg detection and action tests against the real frontend/admin scripts.
 *
 * These load lib/wp-easter-egg.js and lib/wp-easter-egg-admin.js rather than
 * reimplementing the plugin functions in the test file.
 */

const fs = require( 'fs' );
const path = require( 'path' );

const FRONTEND_SRC = fs.readFileSync( path.join( __dirname, '../../lib/wp-easter-egg.js' ), 'utf8' );
const ADMIN_SRC = fs.readFileSync( path.join( __dirname, '../../lib/wp-easter-egg-admin.js' ), 'utf8' );

const KONAMI_ARROWS = [
	[ 'ArrowUp', 38 ],
	[ 'ArrowUp', 38 ],
	[ 'ArrowDown', 40 ],
	[ 'ArrowDown', 40 ],
	[ 'ArrowLeft', 37 ],
	[ 'ArrowRight', 39 ],
	[ 'ArrowLeft', 37 ],
	[ 'ArrowRight', 39 ],
];

function dispatchKey( target, key, keyCode ) {
	const event = new KeyboardEvent( 'keydown', {
		key: key,
		bubbles: true,
		cancelable: true,
	} );
	if ( keyCode ) {
		Object.defineProperty( event, 'keyCode', { get: () => keyCode } );
		Object.defineProperty( event, 'which', { get: () => keyCode } );
	}
	target.dispatchEvent( event );
	return event;
}

function typeKonami( letters ) {
	KONAMI_ARROWS.forEach( ( pair ) => dispatchKey( window, pair[ 0 ], pair[ 1 ] ) );
	dispatchKey( window, letters[ 0 ], letters[ 0 ].toUpperCase().charCodeAt( 0 ) );
	dispatchKey( window, letters[ 1 ], letters[ 1 ].toUpperCase().charCodeAt( 0 ) );
}

function loadFrontend( config ) {
	window.wpee_config = config;
	window.WP_Easter_Egg = {};
	window.eval( FRONTEND_SRC );
	if ( 'loading' === document.readyState ) {
		document.dispatchEvent( new Event( 'DOMContentLoaded' ) );
	}
}

function adminMarkup() {
	document.body.innerHTML =
		'<table>' +
		'<tr><td><select name="wp_easter_egg_settings[action]"><option value="custom_js" selected>Custom JS</option></select></td></tr>' +
		'<tr><td><select name="wp_easter_egg_settings[type]"><option value="custom" selected>Custom</option></select></td></tr>' +
		'<tr><td><input name="wp_easter_egg_settings[custom_code]" value="" /><input type="checkbox" id="keycode-helper" checked /></td></tr>' +
		'<tr><td><input id="_wp_easter_egg_image" /><div class="uploader"><img id="image_preview" /></div><button id="_wp_easter_egg_image_button">Upload</button></td></tr>' +
		'<tr><td><textarea name="wp_easter_egg_settings[custom_js]"></textarea></td></tr>' +
		'</table>';
}

describe( 'WP Easter Egg detection against plugin source', () => {
	let originalAdd;
	let bound;

	beforeEach( () => {
		jest.useFakeTimers();
		document.body.innerHTML = '';
		document.body.style.transform = '';
		delete window.__wpeeCustomJsRan;
		window.Audio = function Audio() {
			this.canPlayType = function () {
				return 'maybe';
			};
		};
		window.HTMLMediaElement.prototype.play = function () {
			return Promise.resolve();
		};
		bound = [];
		originalAdd = window.addEventListener;
		window.addEventListener = function ( type, listener, options ) {
			bound.push( [ window, type, listener, options ] );
			return originalAdd.call( window, type, listener, options );
		};
	} );

	afterEach( () => {
		bound.forEach( ( entry ) => {
			entry[ 0 ].removeEventListener( entry[ 1 ], entry[ 2 ], entry[ 3 ] );
		} );
		window.addEventListener = originalAdd;
		jest.runOnlyPendingTimers();
		jest.useRealTimers();
	} );

	test( 'maps lowercase b and a so a normally typed Konami code can complete', () => {
		loadFrontend( { type: 'konami', action: 'rotate_screen' } );

		expect( window.WP_Easter_Egg.keyToKeyCode( 'b' ) ).toBe( 66 );
		expect( window.WP_Easter_Egg.keyToKeyCode( 'a' ) ).toBe( 65 );
	} );

	test( 'triggers the configured action when the Konami code is typed in lowercase', () => {
		loadFrontend( {
			type: 'konami',
			action: 'custom_js',
			custom_js: 'window.__wpeeCustomJsRan = true;',
		} );

		typeKonami( [ 'b', 'a' ] );

		expect( window.__wpeeCustomJsRan ).toBe( true );
	} );

	test( 'runs Custom JS when the Konami code is entered', () => {
		loadFrontend( {
			type: 'konami',
			action: 'custom_js',
			custom_js: 'window.__wpeeCustomJsRan = "ran";',
		} );

		typeKonami( [ 'B', 'A' ] );

		expect( window.__wpeeCustomJsRan ).toBe( 'ran' );
	} );

	test( 'maps digit keys so custom codes recorded by the keycode helper still match', () => {
		loadFrontend( {
			type: 'custom',
			custom_code: '49,49',
			action: 'custom_js',
			custom_js: 'window.__wpeeCustomJsRan = true;',
		} );

		dispatchKey( window, '1', 49 );
		dispatchKey( window, '1', 49 );

		expect( window.__wpeeCustomJsRan ).toBe( true );
	} );

	test( 'finishes Rotate Screen by returning the page to an unrotated transform', () => {
		loadFrontend( { type: 'konami', action: 'rotate_screen' } );
		typeKonami( [ 'B', 'A' ] );

		jest.advanceTimersByTime( 2500 );

		expect( document.body.style.transform === '' || document.body.style.transform === 'rotate(0deg)' || document.body.style.transform === 'rotate(360deg)' ).toBe( true );
		expect( document.body.style.transform ).not.toBe( 'rotate(345deg)' );
	} );

	test( 'places the top image action at the top of the screen', () => {
		loadFrontend( {
			type: 'konami',
			action: 'move_image_across_top',
			image: 'https://example.test/egg.png',
		} );
		typeKonami( [ 'B', 'A' ] );

		const img = document.querySelector( 'img' );
		expect( img ).not.toBeNull();
		expect( img.style.top ).not.toBe( '50%' );
		expect( img.style.transform ).not.toBe( 'translate(-50%, -50%)' );
	} );

	test( 'attaches Raptorize audio when the browser can play mpeg', () => {
		loadFrontend( {
			type: 'konami',
			action: 'raptorize',
			raptor_path: 'https://example.test/raptorize/',
		} );
		typeKonami( [ 'B', 'A' ] );

		expect( document.getElementById( 'elRaptor' ) ).not.toBeNull();
		expect( document.getElementById( 'elRaptorShriek' ) ).not.toBeNull();
	} );
} );

describe( 'WP Easter Egg admin keycode helper', () => {
	beforeEach( () => {
		adminMarkup();
		window.WP_Easter_Egg_Admin = {};
		window.eval( ADMIN_SRC );
		if ( 'loading' === document.readyState ) {
			document.dispatchEvent( new Event( 'DOMContentLoaded' ) );
		}
	} );

	test( 'records the keyCode and calls preventDefault so the typed character is not inserted', () => {
		const input = document.querySelector( 'input[name="wp_easter_egg_settings[custom_code]"]' );
		const event = dispatchKey( input, 'a', 65 );

		expect( input.value ).toBe( '65' );
		expect( event.defaultPrevented ).toBe( true );
	} );
} );
