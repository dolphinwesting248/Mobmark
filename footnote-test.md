# Footnote Test

## Basic Footnotes

Markdown is a lightweight markup language[^1]. It was created by John Gruber[^2].

[^1]: Markdown allows you to write using an easy-to-read, easy-to-write plain text format.
[^2]: John Gruber created Markdown in 2004 with Aaron Swartz.

## Mixed with Superscript

The formula E=mc^2^ was discovered by Einstein[^3].

Note: ^superscript^ should NOT be confused with footnote[^4] markers.

[^3]: Albert Einstein published the theory of special relativity in 1905.
[^4]: Footnotes use `[^label]` syntax, while superscript uses `^text^`.

## Mixed with Other Syntax

This is ==highlighted== text with a footnote[^5]. And here is **bold** with `code` and a footnote[^6].

[^5]: Highlights use `==text==` syntax.
[^6]: Code uses backticks.

## Long Definition

The CommonMark specification[^7] defines a standard markdown syntax.

[^7]: CommonMark is a strongly defined, highly compatible specification of Markdown. It was created by John MacFarlane and others to standardize the language.

## Edge Cases

Text with carets and brackets: x^2^ + y^2^ = z^2^[^8]

[^8]: The Pythagorean theorem is fundamental to Euclidean geometry.

Multiple footnotes in one paragraph[^9] like this[^10].

[^9]: First footnote in the paragraph.
[^10]: Second footnote in the same paragraph.
