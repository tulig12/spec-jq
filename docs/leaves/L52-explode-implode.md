# L52-explode-implode

`explode` and `implode`, code points.

`explode` gives every code point of the string. A value that is not a string raises
`explode input must be a string`.

`implode` builds a string from the code points of an array, truncating each number toward zero. A
code point out of range, negative, or a lone surrogate writes U+FFFD. A value that is not an array
raises `implode input must be an array`; an element that is not a number, or NaN, raises
`"<type> (<value>) can't be imploded, unicode codepoint needs to be numeric"`.
