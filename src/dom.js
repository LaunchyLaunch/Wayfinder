// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (c) 2026 Launch Machine, LLC
// Tiny helpers for building page pieces, shared by the step screens and the log screen.

const WayfinderDom = (function () {
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) { node.className = className; }
    if (text) { node.textContent = text; }
    return node;
  }

  function button(label, className, onClick) {
    const node = element('button', className, label);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  // SVG pieces need their own namespace.
  function svgElement(tag, attributes) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attributes || {}).forEach(function (name) { node.setAttribute(name, attributes[name]); });
    return node;
  }

  return { element: element, button: button, svgElement: svgElement };
})();
