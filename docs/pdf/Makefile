TEX = pdflatex
FLAGS = -interaction=nonstopmode -halt-on-error -output-directory=build
OUT = PARSE_Final_Product.pdf

.PHONY: all clean qa

all: build/$(OUT)
	cp build/$(OUT) $(OUT)
	cp build/$(OUT) /home/sanjiv/Documents/MEETandHACK/$(OUT)

build/$(OUT): main.tex preamble/*.tex figures/*.tex
	mkdir -p build build/pages
	$(TEX) $(FLAGS) -jobname=PARSE_Final_Product main.tex
	$(TEX) $(FLAGS) -jobname=PARSE_Final_Product main.tex

qa: all
	pdfinfo build/$(OUT)
	pdffonts build/$(OUT)
	pdfimages -list build/$(OUT)
	qpdf --check build/$(OUT)
	rm -f build/pages/page-*.png
	pdftoppm -png -r 150 build/$(OUT) build/pages/page
	@echo "--- Overfull hbox > 1pt ---"
	@grep -E "Overfull \\\\hbox \([1-9]|[0-9]{2,}\." build/PARSE_Final_Product.log || echo "NONE"

clean:
	rm -rf build $(OUT)
